const cloud=require('wx-server-sdk')
const tcb=require('@cloudbase/node-sdk')
const crypto=require('crypto')
const {createPublicContentGuard}=require('./public-content')
const guardPublicContent=createPublicContentGuard(cloud)

cloud.init({env:cloud.DYNAMIC_CURRENT_ENV})
const db=cloud.database()
const _=db.command
const adminApp=tcb.init({env:tcb.SYMBOL_CURRENT_ENV})
const adminDb=adminApp.database()

const CELLS='cell_diary_cells'
const RECORDS='cell_diary_records'
const PAIRS='cell_diary_pair_codes'
const LINKS='cell_diary_web_links'
const USAGE='cell_diary_storage_usage'
const LABS='cell_diary_labs'
const LAB_MEMBERS='cell_diary_lab_members'
const HELP_CASES='cell_diary_help_cases'
const HELP_RESPONSES='cell_diary_help_responses'
const REQUIRED_COLLECTIONS=[CELLS,RECORDS,PAIRS,LINKS,USAGE,LABS,LAB_MEMBERS,HELP_CASES,HELP_RESPONSES]
let collectionsReady=false
let collectionsReadyPromise=null

function now(){return Date.now()}
function hash(value){return crypto.createHash('sha256').update(String(value||'')).digest('hex').slice(0,32)}
function randomToken(bytes=18){return crypto.randomBytes(bytes).toString('hex')}
function docId(owner,id){return `${hash(owner).slice(0,12)}_${hash(id).slice(0,20)}`}
function labDocId(labId){return docId('lab',labId)}
function helpDocId(helpCaseId){return docId('help',helpCaseId)}
function memberDocId(labId,owner){return docId(labId,owner)}
function responseDocId(helpCaseId,owner){return docId(helpCaseId,owner)}
function clean(value,max=500){return String(value==null?'':value).trim().slice(0,max)}
function clone(value){return JSON.parse(JSON.stringify(value||{}))}
function cleanArray(items,maxItems=12,maxLen=80){return [...new Set((Array.isArray(items)?items:[]).map(x=>clean(x,maxLen)).filter(Boolean))].slice(0,maxItems)}
function isCollectionExistsError(err){
  const text=String(err&&((err.code||'')+' '+(err.message||err.errMsg||''))||'').toLowerCase()
  return text.includes('already exist')||text.includes('collection exist')||text.includes('database_collection_exist')||text.includes('database_collection_already_exist')||text.includes('resourceexist')||text.includes('resource exist')||text.includes('table exist')||text.includes('table already exist')||text.includes('409')
}
function isFileMissingError(err){
  const text=String(err&&((err.code||'')+' '+(err.message||err.errMsg||''))||'').toLowerCase()
  return text.includes('not found')||text.includes('not exist')||text.includes('file_not_exist')||text.includes('resource not exist')
}
async function ensureCollections(){
  if(collectionsReady)return
  if(collectionsReadyPromise)return collectionsReadyPromise
  collectionsReadyPromise=(async()=>{
    for(const name of REQUIRED_COLLECTIONS){
      try{await adminDb.createCollection(name)}catch(err){if(!isCollectionExistsError(err))throw err}
    }
    collectionsReady=true
  })()
  try{await collectionsReadyPromise}finally{collectionsReadyPromise=null}
}
function safeCell(raw){const x=clone(raw);delete x._id;delete x._openid;delete x.ownerOpenId;delete x.images;return x}
function safeRecord(raw){
  const x=clone(raw);delete x._id;delete x._openid;delete x.ownerOpenId;delete x.images
  if(Array.isArray(x.imageMeta))x.imageMeta=x.imageMeta.map(item=>({favorite:!!(item&&item.favorite),note:clean(item&&item.note,300),cloudFileID:clean(item&&item.cloudFileID,1000),cloudSize:Number(item&&item.cloudSize||0),cloudUploadedAt:Number(item&&item.cloudUploadedAt||0)}))
  if(Array.isArray(x.operations))x.operations=cleanArray(x.operations,12,80)
  if(x.plating&&typeof x.plating==='object')x.plating={plateId:clean(x.plating.plateId,80),plateFormat:clean(x.plating.plateFormat,40),customPlateFormat:clean(x.plating.customPlateFormat,40),wells:cleanArray(x.plating.wells,96,12),seedingDensity:clean(x.plating.seedingDensity,80),volume:clean(x.plating.volume,80)}
  return x
}

async function rawUsage(owner){let data=null;try{data=(await db.collection(USAGE).doc(hash(owner)).get()).data}catch(err){};return data||{}}
function shapedUsage(data){
  const usedBytes=Math.max(0,Number(data&&data.usedBytes||0)),quotaBytes=Math.max(0,Number(data&&data.quotaBytes||0)),planExpiresAt=Number(data&&data.planExpiresAt||0)||null
  const planActive=quotaBytes>0&&(!planExpiresAt||planExpiresAt>now())
  return {usedBytes,quotaBytes,remainingBytes:Math.max(0,quotaBytes-usedBytes),plan:clean(data&&data.plan,80)||'free-text',planActive,planExpiresAt,textSyncConsent:!!Number(data&&data.textSyncConsentAt||0),imageSyncConsent:!!Number(data&&data.imageSyncConsentAt||0),aiVisionConsent:!!Number(data&&data.aiVisionConsentAt||0),imageAutoUpload:false}
}
async function usageStatus(owner){return shapedUsage(await rawUsage(owner))}
async function patchUsage(owner,patch){
  const tx=await adminDb.startTransaction()
  try{
    const ref=tx.collection(USAGE).doc(hash(owner)),result=await ref.get(),current=(Array.isArray(result.data)?result.data[0]:result.data)||{}
    const next=Object.assign({ownerOpenId:owner,usedBytes:0,quotaBytes:0,plan:'free-text'},current,patch,{ownerOpenId:owner,updatedAt:adminDb.serverDate()})
    delete next._id;delete next._openid
    if(!next.createdAt)next.createdAt=adminDb.serverDate()
    await ref.set(next);await tx.commit();return shapedUsage(next)
  }catch(err){await tx.rollback().catch(()=>{});throw err}
}
async function setSyncPreferences(owner,event){
  const current=await rawUsage(owner),t=now()
  return patchUsage(owner,{textSyncConsentAt:event.textSync===true?(Number(current.textSyncConsentAt||0)||t):0,imageSyncConsentAt:event.imageSync===true?(Number(current.imageSyncConsentAt||0)||t):0})
}
function requireTextConsent(usage){if(!usage.textSyncConsent)throw new Error('TEXT_SYNC_CONSENT_REQUIRED')}
function imageBlockReason(usage,extraBytes){
  if(!usage.imageSyncConsent)return 'IMAGE_SYNC_CONSENT_REQUIRED'
  if(!usage.planActive)return 'SPACE_PLAN_REQUIRED'
  if(Math.max(0,Number(extraBytes||0))>usage.remainingBytes)return 'CLOUD_STORAGE_QUOTA_EXCEEDED'
  return ''
}
async function quotaCheck(owner,size){
  const usage=await usageStatus(owner),requestedBytes=Math.max(0,Number(size||0)),reason=imageBlockReason(usage,requestedBytes)
  return Object.assign({allowed:!reason,reason,requestedBytes},usage)
}
async function setUsedBytes(owner,nextBytes){return patchUsage(owner,{usedBytes:Math.max(0,Number(nextBytes||0))})}

function recordCloudFiles(record){
  const fileIDs=[],seen=new Set();let totalBytes=0
  ;(Array.isArray(record&&record.imageMeta)?record.imageMeta:[]).forEach(item=>{const fileID=clean(item&&item.cloudFileID,1000);if(fileID&&!seen.has(fileID)){seen.add(fileID);fileIDs.push(fileID);totalBytes+=Math.max(0,Number(item&&item.cloudSize||0))}})
  return {fileIDs,totalBytes}
}
async function deleteCloudFiles(fileIDs){for(const fileID of [...new Set((fileIDs||[]).filter(Boolean))]){try{await cloud.deleteFile({fileList:[fileID]})}catch(err){if(!isFileMissingError(err)){console.error('[syncDiary] cloud file delete failed',fileID,err);throw new Error('CLOUD_IMAGE_DELETE_FAILED')}}}}
async function reduceUsage(owner,bytes){const amount=Math.max(0,Number(bytes||0));if(!amount)return;const usage=await usageStatus(owner);await setUsedBytes(owner,usage.usedBytes-amount)}
async function setEntity(owner,entity,payload){
  const id=clean(payload&&payload.id,160);if(!id)throw new Error('LOCAL_ID_REQUIRED')
  const collection=entity==='cell'?CELLS:RECORDS,safe=entity==='cell'?safeCell(payload):safeRecord(payload)
  await db.collection(collection).doc(docId(owner,id)).set({data:Object.assign({},safe,{ownerOpenId:owner,localId:id,cloudUpdatedAt:db.serverDate(),clientUpdatedAt:Number(payload.updatedAt||payload.createdAt||now())})})
}
async function deleteRecordDocument(owner,record){if(!record)return;const files=recordCloudFiles(record);await deleteCloudFiles(files.fileIDs);const id=record._id||docId(owner,clean(record.localId||record.id,160));await db.collection(RECORDS).doc(id).remove();await reduceUsage(owner,files.totalBytes)}
async function deleteRecord(owner,id){let record=null;try{record=(await db.collection(RECORDS).doc(docId(owner,id)).get()).data}catch(err){return};await deleteRecordDocument(owner,record)}
async function deleteCell(owner,id){const res=await db.collection(RECORDS).where({ownerOpenId:owner,cellId:id}).limit(1000).get();for(const item of res.data||[])await deleteRecordDocument(owner,item);await db.collection(CELLS).doc(docId(owner,id)).remove().catch(()=>{})}
async function clearOwnedCellsAndRecords(owner){
  const records=await db.collection(RECORDS).where({ownerOpenId:owner}).limit(1000).get();for(const item of records.data||[])await deleteRecordDocument(owner,item)
  const cells=await db.collection(CELLS).where({ownerOpenId:owner}).limit(1000).get();for(const item of cells.data||[])await db.collection(CELLS).doc(item._id).remove().catch(()=>{})
  return {cells:(cells.data||[]).length,records:(records.data||[]).length}
}
async function batchMutate(owner,mutations){
  requireTextConsent(await usageStatus(owner))
  const list=Array.isArray(mutations)?mutations.slice(0,50):[]
  for(const m of list){const entity=m&&m.entity==='cell'?'cell':'record',op=m&&m.op||'upsert';if(op==='upsert')await setEntity(owner,entity,m.doc||{});else if(op==='delete')entity==='cell'?await deleteCell(owner,clean(m.id,160)):await deleteRecord(owner,clean(m.id,160));else if(op==='clearAll')await clearOwnedCellsAndRecords(owner)}
  return {count:list.length}
}
async function seed(owner,cells,records){requireTextConsent(await usageStatus(owner));for(const cell of (Array.isArray(cells)?cells:[]).slice(0,500))await setEntity(owner,'cell',cell);for(const record of (Array.isArray(records)?records:[]).slice(0,1000))await setEntity(owner,'record',record);return {cells:(cells||[]).length,records:(records||[]).length}}
function stripServer(item){const x=clone(item);delete x._id;delete x._openid;delete x.ownerOpenId;delete x.cloudUpdatedAt;delete x.localId;return x}
async function snapshot(owner){requireTextConsent(await usageStatus(owner));const [cells,records]=await Promise.all([db.collection(CELLS).where({ownerOpenId:owner}).limit(1000).get(),db.collection(RECORDS).where({ownerOpenId:owner}).limit(1000).get()]);return {cells:(cells.data||[]).map(stripServer),records:(records.data||[]).map(stripServer)}}
async function createPairCode(owner){
  requireTextConsent(await usageStatus(owner));let code=''
  for(let i=0;i<5;i++){code=String(Math.floor(100000+Math.random()*900000));try{await db.collection(PAIRS).doc(code).set({data:{ownerOpenId:owner,createdAt:db.serverDate(),clientCreatedAt:now(),expiresAt:now()+10*60*1000,used:false}});break}catch(err){code=''}}
  if(!code)throw new Error('PAIR_CODE_CREATE_FAILED');return {code,expiresIn:600}
}
async function registerImage(owner,event){
  const recordId=clean(event.recordId,160),index=Math.max(0,Number(event.index||0)),fileID=clean(event.fileID,1000),size=Math.max(0,Number(event.size||0));if(!recordId||!fileID||!size)throw new Error('IMAGE_META_REQUIRED')
  const rid=docId(owner,recordId);let record;try{record=(await db.collection(RECORDS).doc(rid).get()).data}catch(err){throw new Error('CLOUD_RECORD_NOT_FOUND')}
  const meta=Array.isArray(record.imageMeta)?record.imageMeta.slice():[];while(meta.length<=index)meta.push({favorite:false,note:''})
  const old=meta[index]||{},oldSize=Math.max(0,Number(old.cloudSize||0)),oldFile=clean(old.cloudFileID,1000),usage=await usageStatus(owner),delta=Math.max(0,size-oldSize),reason=imageBlockReason(usage,delta)
  if(reason)throw new Error(reason)
  meta[index]=Object.assign({},old,{cloudFileID:fileID,cloudSize:size,cloudUploadedAt:now()})
  await db.collection(RECORDS).doc(rid).update({data:{imageMeta:meta,cloudUpdatedAt:db.serverDate()}})
  const nextUsage=await setUsedBytes(owner,usage.usedBytes+size-oldSize)
  if(oldFile&&oldFile!==fileID)await cloud.deleteFile({fileList:[oldFile]}).catch(()=>{})
  return {cloudFileID:fileID,cloudSize:size,cloudUploadedAt:meta[index].cloudUploadedAt,usage:nextUsage}
}
async function removeCloudImage(owner,event){
  const recordId=clean(event.recordId,160),index=Math.max(0,Number(event.index||0)),rid=docId(owner,recordId);let record
  try{record=(await db.collection(RECORDS).doc(rid).get()).data}catch(err){throw new Error('CLOUD_RECORD_NOT_FOUND')}
  const meta=Array.isArray(record.imageMeta)?record.imageMeta.slice():[],old=meta[index]||{},fileID=clean(old.cloudFileID,1000),oldSize=Math.max(0,Number(old.cloudSize||0))
  if(fileID)await deleteCloudFiles([fileID]);if(meta[index])meta[index]=Object.assign({},old,{cloudFileID:'',cloudSize:0,cloudUploadedAt:0})
  await db.collection(RECORDS).doc(rid).update({data:{imageMeta:meta,cloudUpdatedAt:db.serverDate()}});if(oldSize)await reduceUsage(owner,oldSize)
  return {removed:!!fileID,usage:await usageStatus(owner)}
}

async function uniqueJoinCode(){for(let i=0;i<12;i++){const code=String(Math.floor(100000+Math.random()*900000)),found=await db.collection(LABS).where({joinCode:code}).limit(1).get();if(!(found.data||[]).length)return code}throw new Error('LAB_JOIN_CODE_CREATE_FAILED')}
async function membership(owner,labId){if(!labId)return null;try{return (await db.collection(LAB_MEMBERS).doc(memberDocId(labId,owner)).get()).data||null}catch(err){return null}}
async function requireMembership(owner,labId){const m=await membership(owner,labId);if(!m)throw new Error('LAB_MEMBERSHIP_REQUIRED');return m}
async function getLab(labId){try{return (await db.collection(LABS).doc(labDocId(labId)).get()).data||null}catch(err){return null}}
function safeLab(raw,member){if(!raw)return null;return {labId:raw.labId,name:raw.name,joinCode:raw.joinCode,createdAt:Number(raw.clientCreatedAt||0),memberRole:member&&member.role||'',memberDisplayName:member&&member.displayName||''}}
async function createLab(owner,event){
  const name=clean(event.name,80);if(!name)throw new Error('LAB_NAME_REQUIRED');const displayName=clean(event.displayName,40)||'发起人',labId=`lab_${now()}_${randomToken(4)}`,joinCode=await uniqueJoinCode(),lab={labId,name,joinCode,ownerOpenId:owner,clientCreatedAt:now(),createdAt:db.serverDate(),updatedAt:db.serverDate()}
  await db.collection(LABS).doc(labDocId(labId)).set({data:lab});const member={labId,memberOpenId:owner,displayName,role:'owner',clientJoinedAt:now(),joinedAt:db.serverDate()};await db.collection(LAB_MEMBERS).doc(memberDocId(labId,owner)).set({data:member});return safeLab(lab,member)
}
async function joinLab(owner,event){
  const joinCode=clean(event.joinCode,12),displayName=clean(event.displayName,40)||'成员';if(!joinCode)throw new Error('LAB_JOIN_CODE_REQUIRED')
  const found=await db.collection(LABS).where({joinCode}).limit(1).get(),lab=(found.data||[])[0];if(!lab)throw new Error('LAB_NOT_FOUND')
  let member=await membership(owner,lab.labId);if(!member){member={labId:lab.labId,memberOpenId:owner,displayName,role:'member',clientJoinedAt:now(),joinedAt:db.serverDate()};await db.collection(LAB_MEMBERS).doc(memberDocId(lab.labId,owner)).set({data:member})}else if(displayName&&displayName!==member.displayName){member=Object.assign({},member,{displayName});await db.collection(LAB_MEMBERS).doc(memberDocId(lab.labId,owner)).update({data:{displayName,updatedAt:db.serverDate()}})}
  return safeLab(lab,member)
}
async function myLabs(owner){const members=(await db.collection(LAB_MEMBERS).where({memberOpenId:owner}).limit(100).get()).data||[],result=[];for(const member of members){const lab=await getLab(member.labId);if(lab)result.push(safeLab(lab,member))}return result.sort((a,b)=>Number(b.createdAt)-Number(a.createdAt))}
async function labDetail(owner,event){const labId=clean(event.labId,160),member=await requireMembership(owner,labId),lab=await getLab(labId);if(!lab)throw new Error('LAB_NOT_FOUND');const members=(await db.collection(LAB_MEMBERS).where({labId}).limit(200).get()).data||[];return Object.assign(safeLab(lab,member),{memberCount:members.length,members:members.map(x=>({displayName:x.displayName||'成员',role:x.role||'member'}))})}
function safeHelpContext(event){
  const c=event&&event.context||{}
  return {cellName:clean(c.cellName||event.cellName,80),passage:clean(c.passage,40),condition:clean(c.condition,160),confluence:Number.isFinite(Number(c.confluence))?Number(c.confluence):null,operation:clean(c.operation,80),score:clean(c.score,40),morphology:clean(c.morphology,160),dayLabel:clean(c.dayLabel,80),previousDayLabel:clean(c.previousDayLabel,80),createdAt:Number(c.createdAt||0)}
}
async function publishHelpCase(owner,event){
  const labId=clean(event.labId,160);let member=null;if(labId)member=await requireMembership(owner,labId)
  const question=clean(event.question,300);if(!question)throw new Error('HELP_QUESTION_REQUIRED');const context=safeHelpContext(event),posterFileID=clean(event.posterFileID,1000),allowedCategories=['image_review','operation_advice','contamination_state','cell_resource_lead'],category=allowedCategories.includes(event.category)?event.category:'image_review',helpCaseId=`help_${now()}_${randomToken(5)}`,shareToken=randomToken(18)
  const data={helpCaseId,ownerOpenId:owner,labId,visibility:labId?'lab':'link',status:'open',category,question,context,authorDisplayName:clean(event.displayName,40)||(member&&member.displayName)||'一位同学',posterFileID,originCellId:clean(event.originCellId,160),originRecordId:clean(event.originRecordId,160),feedbackCount:0,shareTokenHash:hash(shareToken),clientCreatedAt:now(),createdAt:db.serverDate(),updatedAt:db.serverDate()}
  await db.collection(HELP_CASES).doc(helpDocId(helpCaseId)).set({data});return {helpCaseId,shareToken,status:'open',labId}
}
async function assignHelpCaseToLab(owner,event){const helpCaseId=clean(event.helpCaseId,160),labId=clean(event.labId,160);if(!helpCaseId||!labId)throw new Error('HELP_LAB_REQUIRED');const member=await requireMembership(owner,labId),caseData=await getHelpRaw(helpCaseId);if(!caseData)throw new Error('HELP_CASE_NOT_FOUND');if(caseData.ownerOpenId!==owner)throw new Error('HELP_OWNER_REQUIRED');await db.collection(HELP_CASES).doc(helpDocId(helpCaseId)).update({data:{labId,visibility:'lab',authorDisplayName:member.displayName||caseData.authorDisplayName||'一位同学',updatedAt:db.serverDate()}});return {helpCaseId,labId}}
async function updateHelpCase(owner,event){const helpCaseId=clean(event.helpCaseId,160),caseData=await getHelpRaw(helpCaseId);if(!caseData)throw new Error('HELP_CASE_NOT_FOUND');if(caseData.ownerOpenId!==owner)throw new Error('HELP_OWNER_REQUIRED');if(caseData.status==='resolved')throw new Error('HELP_CASE_RESOLVED');const patch={updatedAt:db.serverDate()};if(event.question!==undefined){const q=clean(event.question,300);if(q)patch.question=q}if(event.category!==undefined){const allowed=['image_review','operation_advice','contamination_state','cell_resource_lead'];if(allowed.includes(event.category))patch.category=event.category}if(event.context)patch.context=safeHelpContext(event);if(event.posterFileID!==undefined)patch.posterFileID=clean(event.posterFileID,1000);await db.collection(HELP_CASES).doc(helpDocId(helpCaseId)).update({data:patch});return {helpCaseId,status:'open'}}
async function updateHelpPoster(owner,event){const helpCaseId=clean(event.helpCaseId,160),posterFileID=clean(event.posterFileID,1000),caseData=await getHelpRaw(helpCaseId);if(!caseData)throw new Error('HELP_CASE_NOT_FOUND');if(caseData.ownerOpenId!==owner)throw new Error('HELP_OWNER_REQUIRED');await db.collection(HELP_CASES).doc(helpDocId(helpCaseId)).update({data:{posterFileID,updatedAt:db.serverDate()}});return {helpCaseId,posterFileID}}
async function getHelpRaw(helpCaseId){try{return (await db.collection(HELP_CASES).doc(helpDocId(helpCaseId)).get()).data||null}catch(err){return null}}
async function canAccessHelp(owner,caseData,token){if(!caseData)return false;if(caseData.ownerOpenId===owner)return true;if(caseData.labId&&await membership(owner,caseData.labId))return true;return !!(token&&caseData.shareTokenHash===hash(token))}
function safeCase(caseData,isOwner=false){return {helpCaseId:caseData.helpCaseId,labId:caseData.labId||'',visibility:caseData.visibility||'link',status:caseData.status||'open',category:caseData.category||'image_review',question:caseData.question||'',context:caseData.context||{},authorDisplayName:caseData.authorDisplayName||'一位同学',posterFileID:caseData.posterFileID||'',feedbackCount:Number(caseData.feedbackCount||0),clientCreatedAt:Number(caseData.clientCreatedAt||0),isOwner,outcome:caseData.outcome||'',actualAction:caseData.actualAction||'',outcomeNote:caseData.outcomeNote||'',followUpRecordId:caseData.followUpRecordId||'',resolvedAt:Number(caseData.resolvedAt||0)}}
async function getHelpCase(owner,event){const helpCaseId=clean(event.helpCaseId,160),token=clean(event.shareToken,200),caseData=await getHelpRaw(helpCaseId);if(!caseData)throw new Error('HELP_CASE_NOT_FOUND');if(!(await canAccessHelp(owner,caseData,token)))throw new Error('HELP_ACCESS_DENIED');const responses=(await db.collection(HELP_RESPONSES).where({helpCaseId}).limit(200).get()).data||[];responses.sort((a,b)=>Number(a.clientCreatedAt||0)-Number(b.clientCreatedAt||0));return {case:safeCase(caseData,caseData.ownerOpenId===owner),responses:responses.map(x=>({responseId:x.responseId,displayName:x.displayName||'一位同门',judgment:x.judgment||'unclear',suggestions:Array.isArray(x.suggestions)?x.suggestions:[],note:x.note||'',clientCreatedAt:Number(x.clientCreatedAt||0)}))}}
async function addHelpFeedback(owner,event){const helpCaseId=clean(event.helpCaseId,160),token=clean(event.shareToken,200),caseData=await getHelpRaw(helpCaseId);if(!caseData)throw new Error('HELP_CASE_NOT_FOUND');if(caseData.status==='resolved')throw new Error('HELP_CASE_RESOLVED');if(!(await canAccessHelp(owner,caseData,token)))throw new Error('HELP_ACCESS_DENIED');const allowed=['normal','watch','abnormal','unclear'],judgment=allowed.includes(event.judgment)?event.judgment:'unclear',suggestions=cleanArray(event.suggestions,10,100),note=clean(event.note,800);let displayName=clean(event.displayName,40)||'一位同门';if(caseData.labId){const member=await membership(owner,caseData.labId);if(member&&member.displayName)displayName=member.displayName}const id=responseDocId(helpCaseId,owner);let existed=false;try{await db.collection(HELP_RESPONSES).doc(id).get();existed=true}catch(err){}const responseId=`resp_${hash(helpCaseId+owner).slice(0,20)}`,clientCreatedAt=now();await db.collection(HELP_RESPONSES).doc(id).set({data:{responseId,helpCaseId,responderOpenId:owner,displayName,judgment,suggestions,note,clientCreatedAt,createdAt:db.serverDate(),updatedAt:db.serverDate()}});if(!existed)await db.collection(HELP_CASES).doc(helpDocId(helpCaseId)).update({data:{feedbackCount:_.inc(1),updatedAt:db.serverDate()}});return {responseId,updated:existed}}
async function resolveHelpCase(owner,event){const helpCaseId=clean(event.helpCaseId,160),caseData=await getHelpRaw(helpCaseId);if(!caseData)throw new Error('HELP_CASE_NOT_FOUND');if(caseData.ownerOpenId!==owner)throw new Error('HELP_OWNER_REQUIRED');const allowed=['recovered','improved','unchanged','worse','contamination','other','unknown'],outcome=allowed.includes(event.outcome)?event.outcome:'unknown',resolvedAt=now();await db.collection(HELP_CASES).doc(helpDocId(helpCaseId)).update({data:{status:'resolved',outcome,actualAction:clean(event.actualAction,500),outcomeNote:clean(event.outcomeNote,800),followUpRecordId:clean(event.followUpRecordId,160),resolvedAt,updatedAt:db.serverDate()}});return {helpCaseId,status:'resolved',outcome,resolvedAt}}
async function deleteHelpCase(owner,event){const helpCaseId=clean(event.helpCaseId,160),caseData=await getHelpRaw(helpCaseId);if(!caseData)throw new Error('HELP_CASE_NOT_FOUND');if(caseData.ownerOpenId!==owner)throw new Error('HELP_OWNER_REQUIRED');const posterFileID=clean(caseData.posterFileID,1000);if(posterFileID)await deleteCloudFiles([posterFileID]);const responses=(await db.collection(HELP_RESPONSES).where({helpCaseId}).limit(200).get()).data||[];for(const response of responses)await db.collection(HELP_RESPONSES).doc(response._id).remove().catch(()=>{});await db.collection(HELP_CASES).doc(helpDocId(helpCaseId)).remove();return {helpCaseId,deleted:true,responseCount:responses.length}}
async function listLabHelp(owner,event){const labId=clean(event.labId,160);await requireMembership(owner,labId);const result=await db.collection(HELP_CASES).where({labId}).limit(200).get();return (result.data||[]).sort((a,b)=>Number(b.clientCreatedAt||0)-Number(a.clientCreatedAt||0)).map(x=>safeCase(x,x.ownerOpenId===owner))}

exports.main=async(event)=>{
  const {OPENID}=cloud.getWXContext();if(!OPENID)return {success:false,error:'OPENID_MISSING'}
  try{
    const action=clean(event&&event.action,40)
    await guardPublicContent(action,event)
    await ensureCollections()
    if(action==='setSyncPreferences')return {success:true,result:await setSyncPreferences(OPENID,event)}
    if(action==='batchMutate')return {success:true,result:await batchMutate(OPENID,event.mutations)}
    if(action==='seed')return {success:true,result:await seed(OPENID,event.cells,event.records)}
    if(action==='snapshot')return {success:true,result:await snapshot(OPENID)}
    if(action==='createPairCode')return {success:true,result:await createPairCode(OPENID)}
    if(action==='quotaCheck')return {success:true,result:await quotaCheck(OPENID,event.size)}
    if(action==='registerImage')return {success:true,result:await registerImage(OPENID,event)}
    if(action==='removeCloudImage')return {success:true,result:await removeCloudImage(OPENID,event)}
    if(action==='usage')return {success:true,result:await usageStatus(OPENID)}
    if(action==='createLab')return {success:true,result:await createLab(OPENID,event)}
    if(action==='joinLab')return {success:true,result:await joinLab(OPENID,event)}
    if(action==='myLabs')return {success:true,result:await myLabs(OPENID)}
    if(action==='labDetail')return {success:true,result:await labDetail(OPENID,event)}
    if(action==='publishHelpCase')return {success:true,result:await publishHelpCase(OPENID,event)}
    if(action==='assignHelpCaseToLab')return {success:true,result:await assignHelpCaseToLab(OPENID,event)}
    if(action==='updateHelpCase')return {success:true,result:await updateHelpCase(OPENID,event)}
    if(action==='updateHelpPoster')return {success:true,result:await updateHelpPoster(OPENID,event)}
    if(action==='getHelpCase')return {success:true,result:await getHelpCase(OPENID,event)}
    if(action==='addHelpFeedback')return {success:true,result:await addHelpFeedback(OPENID,event)}
    if(action==='resolveHelpCase')return {success:true,result:await resolveHelpCase(OPENID,event)}
    if(action==='deleteHelpCase')return {success:true,result:await deleteHelpCase(OPENID,event)}
    if(action==='listLabHelp')return {success:true,result:await listLabHelp(OPENID,event)}
    return {success:false,error:'UNKNOWN_ACTION'}
  }catch(err){console.error('[syncDiary]',err);return {success:false,error:err&&err.message?err.message:'SYNC_FAILED'}}
}
