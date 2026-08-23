const tcb=require('@cloudbase/node-sdk')
const crypto=require('crypto')

const app=tcb.init({env:tcb.SYMBOL_CURRENT_ENV})
const db=app.database()
const auth=app.auth()

const CELLS='cell_diary_cells'
const RECORDS='cell_diary_records'
const PAIRS='cell_diary_pair_codes'
const LINKS='cell_diary_web_links'
const USAGE='cell_diary_storage_usage'
const REQUIRED_COLLECTIONS=[CELLS,RECORDS,PAIRS,LINKS,USAGE]
let collectionsReady=false
let collectionsReadyPromise=null

function hash(value){return crypto.createHash('sha256').update(String(value||'')).digest('hex').slice(0,32)}
function clean(value,max=500){return String(value==null?'':value).trim().slice(0,max)}
function clone(value){return JSON.parse(JSON.stringify(value||{}))}
function firstDoc(res){const data=res&&res.data;return Array.isArray(data)?(data[0]||null):(data||null)}
function isCollectionExistsError(err){
  const text=String(err&&((err.code||'')+' '+(err.message||err.errMsg||''))||'').toLowerCase()
  return text.includes('already exist')||text.includes('collection exist')||text.includes('database_collection_exist')||text.includes('database_collection_already_exist')||text.includes('resourceexist')||text.includes('resource exist')||text.includes('table exist')||text.includes('table already exist')||text.includes('409')
}
async function ensureCollections(){
  if(collectionsReady)return
  if(collectionsReadyPromise)return collectionsReadyPromise
  collectionsReadyPromise=(async()=>{
    for(const name of REQUIRED_COLLECTIONS){
      try{await db.createCollection(name)}catch(err){
        if(!isCollectionExistsError(err))throw err
      }
    }
    collectionsReady=true
  })()
  try{await collectionsReadyPromise}finally{collectionsReadyPromise=null}
}
function stripServer(item){const x=clone(item);delete x._id;delete x._openid;delete x.ownerOpenId;delete x.cloudUpdatedAt;delete x.localId;return x}
function webUid(){const info=auth.getUserInfo()||{};return clean(info.uid,256)}
async function getLink(uid){if(!uid)return null;try{return firstDoc(await db.collection(LINKS).doc(hash(uid)).get())}catch(err){return null}}
async function requireOwner(){const uid=webUid();if(!uid)throw new Error('WEB_AUTH_REQUIRED');const link=await getLink(uid);if(!link||!link.ownerOpenId)throw new Error('WEB_NOT_LINKED');return {uid,ownerOpenId:link.ownerOpenId}}
async function redeem(code){
  const uid=webUid();if(!uid)throw new Error('WEB_AUTH_REQUIRED')
  code=clean(code,12);if(!/^\d{6}$/.test(code))throw new Error('PAIR_CODE_INVALID')
  let pair=null;try{pair=firstDoc(await db.collection(PAIRS).doc(code).get())}catch(err){}
  if(!pair)throw new Error('PAIR_CODE_NOT_FOUND')
  if(pair.used)throw new Error('PAIR_CODE_USED')
  if(Number(pair.expiresAt||0)<Date.now())throw new Error('PAIR_CODE_EXPIRED')
  await db.collection(LINKS).doc(hash(uid)).set({webUid:uid,ownerOpenId:pair.ownerOpenId,createdAt:db.serverDate(),lastSeenAt:db.serverDate(),label:'Web Desktop'})
  await db.collection(PAIRS).doc(code).update({used:true,usedAt:db.serverDate(),webUidHash:hash(uid)})
  return {linked:true}
}
async function status(){const uid=webUid();if(!uid)return {linked:false};const link=await getLink(uid);return {linked:!!(link&&link.ownerOpenId),linkedAt:link&&link.createdAt||null}}
async function unlink(){const uid=webUid();if(!uid)return {unlinked:true};await db.collection(LINKS).doc(hash(uid)).remove().catch(()=>{});return {unlinked:true}}
async function loadUsage(owner){try{const x=firstDoc(await db.collection(USAGE).doc(hash(owner)).get());return {usedBytes:Number(x&&x.usedBytes||0),quotaBytes:null,plan:'beta-manual-upload'}}catch(err){return {usedBytes:0,quotaBytes:null,plan:'beta-manual-upload'}}}
async function resolveImageUrls(records){
  const fileIDs=[]
  for(const r of records){for(const item of (Array.isArray(r.imageMeta)?r.imageMeta:[])){if(item&&item.cloudFileID&&!fileIDs.includes(item.cloudFileID))fileIDs.push(item.cloudFileID)}}
  if(!fileIDs.length)return {}
  const map={}
  try{
    const res=await app.getTempFileURL({fileList:fileIDs})
    for(const item of (res&&res.fileList)||[]){if(item&&item.fileID)map[item.fileID]=item.tempFileURL||item.download_url||''}
  }catch(err){console.warn('[webDiary] temp URL failed',err&&err.message)}
  return map
}
async function snapshot(){
  const {ownerOpenId,uid}=await requireOwner()
  const [cellsRes,recordsRes,usage]=await Promise.all([
    db.collection(CELLS).where({ownerOpenId}).limit(1000).get(),
    db.collection(RECORDS).where({ownerOpenId}).limit(1000).get(),
    loadUsage(ownerOpenId)
  ])
  await db.collection(LINKS).doc(hash(uid)).update({lastSeenAt:db.serverDate()}).catch(()=>{})
  const cells=(cellsRes.data||[]).map(stripServer),records=(recordsRes.data||[]).map(stripServer)
  const imageUrls=await resolveImageUrls(records)
  return {cells,records,imageUrls,usage,imagePolicy:{localByDefault:true,manualCloudUpload:true,webShowsCloudOnly:true}}
}

exports.main=async(event)=>{
  try{
    await ensureCollections()
    const action=clean(event&&event.action,40)
    if(action==='redeemPairCode')return {success:true,result:await redeem(event.code)}
    if(action==='status')return {success:true,result:await status()}
    if(action==='unlink')return {success:true,result:await unlink()}
    if(action==='snapshot')return {success:true,result:await snapshot()}
    return {success:false,error:'UNKNOWN_ACTION'}
  }catch(err){console.error('[webDiary]',err);return {success:false,error:err&&err.message?err.message:'WEB_DIARY_FAILED'}}
}
