const cloud=require('wx-server-sdk')
const tcb=require('@cloudbase/node-sdk')
const crypto=require('crypto')

cloud.init({env:cloud.DYNAMIC_CURRENT_ENV})
const db=cloud.database()
const adminApp=tcb.init({env:tcb.SYMBOL_CURRENT_ENV})
const adminDb=adminApp.database()

const CELLS='cell_diary_cells'
const RECORDS='cell_diary_records'
const PAIRS='cell_diary_pair_codes'
const LINKS='cell_diary_web_links'
const USAGE='cell_diary_storage_usage'
const REQUIRED_COLLECTIONS=[CELLS,RECORDS,PAIRS,LINKS,USAGE]
let collectionsReady=false
let collectionsReadyPromise=null

function now(){return Date.now()}
function hash(value){return crypto.createHash('sha256').update(String(value||'')).digest('hex').slice(0,32)}
function docId(owner,id){return `${hash(owner).slice(0,12)}_${hash(id).slice(0,20)}`}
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

// Reject calls from old mini-program versions before opening any diary collection.
const retiredActions=new Set([
  'createLab','joinLab','myLabs','labDetail',
  'publishHelpCase','assignHelpCaseToLab','updateHelpCase','updateHelpPoster',
  'getHelpCase','addHelpFeedback','resolveHelpCase','deleteHelpCase','listLabHelp'
])

exports.main=async(event)=>{
  const {OPENID}=cloud.getWXContext();if(!OPENID)return {success:false,error:'OPENID_MISSING'}
  try{
    const action=clean(event&&event.action,40)
    if(retiredActions.has(action))return {success:false,error:'FEATURE_RETIRED'}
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
    return {success:false,error:'UNKNOWN_ACTION'}
  }catch(err){console.error('[syncDiary]',err);return {success:false,error:err&&err.message?err.message:'SYNC_FAILED'}}
}
