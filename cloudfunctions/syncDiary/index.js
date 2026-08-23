const cloud=require('wx-server-sdk')
const tcb=require('@cloudbase/node-sdk')
const crypto=require('crypto')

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
const REQUIRED_COLLECTIONS=[CELLS,RECORDS,PAIRS,LINKS,USAGE]
let collectionsReady=false
let collectionsReadyPromise=null

function now(){return Date.now()}
function hash(value){return crypto.createHash('sha256').update(String(value||'')).digest('hex').slice(0,32)}
function docId(owner,id){return `${hash(owner).slice(0,12)}_${hash(id).slice(0,20)}`}
function clean(value,max=500){return String(value==null?'':value).trim().slice(0,max)}
function clone(value){return JSON.parse(JSON.stringify(value||{}))}
function isCollectionExistsError(err){
  const text=String(err&&((err.code||'')+' '+(err.message||err.errMsg||''))||'').toLowerCase()
  return text.includes('already exist')||text.includes('collection exist')||text.includes('database_collection_exist')||text.includes('database_collection_already_exist')||text.includes('resourceexist')||text.includes('resource exist')||text.includes('table exist')||text.includes('table already exist')||text.includes('409')
}
async function ensureCollections(){
  if(collectionsReady)return
  if(collectionsReadyPromise)return collectionsReadyPromise
  collectionsReadyPromise=(async()=>{
    for(const name of REQUIRED_COLLECTIONS){
      try{await adminDb.createCollection(name)}catch(err){
        if(!isCollectionExistsError(err))throw err
      }
    }
    collectionsReady=true
  })()
  try{await collectionsReadyPromise}finally{collectionsReadyPromise=null}
}
function safeCell(raw){
  const x=clone(raw);delete x._id;delete x._openid;delete x.ownerOpenId;delete x.images;return x
}
function safeRecord(raw){
  const x=clone(raw);delete x._id;delete x._openid;delete x.ownerOpenId;delete x.images
  if(Array.isArray(x.imageMeta))x.imageMeta=x.imageMeta.map(item=>({favorite:!!(item&&item.favorite),note:clean(item&&item.note,300),cloudFileID:clean(item&&item.cloudFileID,1000),cloudSize:Number(item&&item.cloudSize||0),cloudUploadedAt:Number(item&&item.cloudUploadedAt||0)}))
  return x
}
async function setEntity(owner,entity,payload){
  const id=clean(payload&&payload.id,160);if(!id)throw new Error('LOCAL_ID_REQUIRED')
  const collection=entity==='cell'?CELLS:RECORDS
  const safe=entity==='cell'?safeCell(payload):safeRecord(payload)
  await db.collection(collection).doc(docId(owner,id)).set({data:Object.assign({},safe,{ownerOpenId:owner,localId:id,cloudUpdatedAt:db.serverDate(),clientUpdatedAt:Number(payload.updatedAt||payload.createdAt||now())})})
}
async function deleteRecord(owner,id){await db.collection(RECORDS).doc(docId(owner,id)).remove().catch(()=>{})}
async function deleteCell(owner,id){
  await db.collection(CELLS).doc(docId(owner,id)).remove().catch(()=>{})
  const res=await db.collection(RECORDS).where({ownerOpenId:owner,cellId:id}).limit(1000).get()
  for(const item of res.data||[])await db.collection(RECORDS).doc(item._id).remove().catch(()=>{})
}
async function batchMutate(owner,mutations){
  const list=Array.isArray(mutations)?mutations.slice(0,50):[]
  for(const m of list){
    const entity=m&&m.entity==='cell'?'cell':'record',op=m&&m.op||'upsert'
    if(op==='upsert')await setEntity(owner,entity,m.doc||{})
    else if(op==='delete')entity==='cell'?await deleteCell(owner,clean(m.id,160)):await deleteRecord(owner,clean(m.id,160))
    else if(op==='clearAll'){
      const cells=await db.collection(CELLS).where({ownerOpenId:owner}).limit(1000).get();for(const x of cells.data||[])await db.collection(CELLS).doc(x._id).remove().catch(()=>{})
      const records=await db.collection(RECORDS).where({ownerOpenId:owner}).limit(1000).get();for(const x of records.data||[])await db.collection(RECORDS).doc(x._id).remove().catch(()=>{})
    }
  }
  return {count:list.length}
}
async function seed(owner,cells,records){
  for(const cell of (Array.isArray(cells)?cells:[]).slice(0,500))await setEntity(owner,'cell',cell)
  for(const record of (Array.isArray(records)?records:[]).slice(0,1000))await setEntity(owner,'record',record)
  return {cells:(cells||[]).length,records:(records||[]).length}
}
function stripServer(item){const x=clone(item);delete x._id;delete x._openid;delete x.ownerOpenId;delete x.cloudUpdatedAt;delete x.localId;return x}
async function snapshot(owner){
  const [cells,records]=await Promise.all([
    db.collection(CELLS).where({ownerOpenId:owner}).limit(1000).get(),
    db.collection(RECORDS).where({ownerOpenId:owner}).limit(1000).get()
  ])
  return {cells:(cells.data||[]).map(stripServer),records:(records.data||[]).map(stripServer)}
}
async function createPairCode(owner){
  let code=''
  for(let i=0;i<5;i++){
    code=String(Math.floor(100000+Math.random()*900000))
    try{await db.collection(PAIRS).doc(code).set({data:{ownerOpenId:owner,createdAt:db.serverDate(),clientCreatedAt:now(),expiresAt:now()+10*60*1000,used:false}});break}catch(err){code=''}
  }
  if(!code)throw new Error('PAIR_CODE_CREATE_FAILED')
  return {code,expiresIn:600}
}
async function usageStatus(owner){
  const id=hash(owner);let data=null
  try{data=(await db.collection(USAGE).doc(id).get()).data}catch(err){}
  return {usedBytes:Number(data&&data.usedBytes||0),quotaBytes:null,plan:'beta-manual-upload',imageAutoUpload:false}
}
async function quotaCheck(owner,size){const usage=await usageStatus(owner);return Object.assign({allowed:true,requestedBytes:Math.max(0,Number(size||0))},usage)}
async function registerImage(owner,event){
  const recordId=clean(event.recordId,160),index=Math.max(0,Number(event.index||0)),fileID=clean(event.fileID,1000),size=Math.max(0,Number(event.size||0))
  if(!recordId||!fileID)throw new Error('IMAGE_META_REQUIRED')
  const rid=docId(owner,recordId);let record
  try{record=(await db.collection(RECORDS).doc(rid).get()).data}catch(err){throw new Error('CLOUD_RECORD_NOT_FOUND')}
  const meta=Array.isArray(record.imageMeta)?record.imageMeta.slice():[]
  while(meta.length<=index)meta.push({favorite:false,note:''})
  const old=meta[index]||{},oldSize=Math.max(0,Number(old.cloudSize||0)),oldFile=clean(old.cloudFileID,1000)
  meta[index]=Object.assign({},old,{cloudFileID:fileID,cloudSize:size,cloudUploadedAt:now()})
  await db.collection(RECORDS).doc(rid).update({data:{imageMeta:meta,cloudUpdatedAt:db.serverDate()}})
  const uid=hash(owner)
  try{await db.collection(USAGE).doc(uid).update({data:{usedBytes:_.inc(size-oldSize),updatedAt:db.serverDate()}})}catch(err){await db.collection(USAGE).doc(uid).set({data:{ownerOpenId:owner,usedBytes:Math.max(0,size-oldSize),createdAt:db.serverDate(),updatedAt:db.serverDate()}})}
  if(oldFile&&oldFile!==fileID)await cloud.deleteFile({fileList:[oldFile]}).catch(()=>{})
  return {cloudFileID:fileID,cloudSize:size,cloudUploadedAt:meta[index].cloudUploadedAt,usage:await usageStatus(owner)}
}
async function removeCloudImage(owner,event){
  const recordId=clean(event.recordId,160),index=Math.max(0,Number(event.index||0)),rid=docId(owner,recordId);let record
  try{record=(await db.collection(RECORDS).doc(rid).get()).data}catch(err){throw new Error('CLOUD_RECORD_NOT_FOUND')}
  const meta=Array.isArray(record.imageMeta)?record.imageMeta.slice():[],old=meta[index]||{},fileID=clean(old.cloudFileID,1000),oldSize=Math.max(0,Number(old.cloudSize||0))
  if(fileID)await cloud.deleteFile({fileList:[fileID]}).catch(()=>{})
  if(meta[index])meta[index]=Object.assign({},old,{cloudFileID:'',cloudSize:0,cloudUploadedAt:0})
  await db.collection(RECORDS).doc(rid).update({data:{imageMeta:meta,cloudUpdatedAt:db.serverDate()}})
  if(oldSize){const uid=hash(owner);await db.collection(USAGE).doc(uid).update({data:{usedBytes:_.inc(-oldSize),updatedAt:db.serverDate()}}).catch(()=>{})}
  return {removed:!!fileID,usage:await usageStatus(owner)}
}

exports.main=async(event)=>{
  const {OPENID}=cloud.getWXContext();if(!OPENID)return {success:false,error:'OPENID_MISSING'}
  try{
    await ensureCollections()
    const action=clean(event&&event.action,40)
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
