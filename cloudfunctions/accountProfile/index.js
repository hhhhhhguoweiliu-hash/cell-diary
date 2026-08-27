const cloud=require('wx-server-sdk')
const tcb=require('@cloudbase/node-sdk')
const crypto=require('crypto')

cloud.init({env:cloud.DYNAMIC_CURRENT_ENV})
const db=cloud.database()
const adminApp=tcb.init({env:tcb.SYMBOL_CURRENT_ENV})
const adminDb=adminApp.database()
const PROFILES='cell_diary_user_profiles'
let collectionReady=false
let collectionReadyPromise=null

function now(){return Date.now()}
function hash(value){return crypto.createHash('sha256').update(String(value||'')).digest('hex')}
function clean(value,max=80){return String(value==null?'':value).trim().slice(0,max)}
function profileDocId(owner){return `profile_${hash(owner).slice(0,28)}`}
function randomUserId(){return `user_${crypto.randomBytes(10).toString('hex')}`}
function isCollectionExistsError(err){
  const text=String(err&&((err.code||'')+' '+(err.message||err.errMsg||''))||'').toLowerCase()
  return text.includes('already exist')||text.includes('collection exist')||text.includes('database_collection_exist')||text.includes('resource exist')||text.includes('table exist')||text.includes('409')
}
async function ensureCollection(){
  if(collectionReady)return
  if(collectionReadyPromise)return collectionReadyPromise
  collectionReadyPromise=(async()=>{
    try{await adminDb.createCollection(PROFILES)}catch(err){if(!isCollectionExistsError(err))throw err}
    collectionReady=true
  })()
  try{await collectionReadyPromise}finally{collectionReadyPromise=null}
}
function safeProfile(raw){
  if(!raw)return {linked:false}
  return {
    linked:true,
    userId:clean(raw.userId,80),
    nickname:clean(raw.nickname,40),
    avatarFileID:clean(raw.avatarFileID,1000),
    profileVersion:Number(raw.profileVersion||1),
    clientCreatedAt:Number(raw.clientCreatedAt||0),
    clientUpdatedAt:Number(raw.clientUpdatedAt||0)
  }
}
async function getRaw(owner){
  try{return (await db.collection(PROFILES).doc(profileDocId(owner)).get()).data||null}catch(err){return null}
}
async function getProfile(owner){return safeProfile(await getRaw(owner))}
async function saveProfile(owner,event){
  const nickname=clean(event.nickname,40)
  if(!nickname)throw new Error('ACCOUNT_NICKNAME_REQUIRED')
  const avatarFileID=clean(event.avatarFileID,1000)
  const old=await getRaw(owner)
  const clientNow=now()
  const data={
    ownerOpenId:owner,
    userId:old&&old.userId||randomUserId(),
    nickname,
    avatarFileID,
    profileVersion:1,
    clientCreatedAt:Number(old&&old.clientCreatedAt||clientNow),
    clientUpdatedAt:clientNow,
    createdAt:old&&old.createdAt||db.serverDate(),
    updatedAt:db.serverDate()
  }
  await db.collection(PROFILES).doc(profileDocId(owner)).set({data})
  const oldAvatar=clean(old&&old.avatarFileID,1000)
  if(oldAvatar&&oldAvatar!==avatarFileID){
    try{await cloud.deleteFile({fileList:[oldAvatar]})}catch(err){console.warn('[accountProfile] old avatar cleanup skipped',err&&err.message)}
  }
  return safeProfile(data)
}
async function deleteProfile(owner){
  const old=await getRaw(owner)
  if(!old)return {deleted:false}
  const avatar=clean(old.avatarFileID,1000)
  if(avatar){try{await cloud.deleteFile({fileList:[avatar]})}catch(err){console.warn('[accountProfile] avatar delete skipped',err&&err.message)}}
  await db.collection(PROFILES).doc(profileDocId(owner)).remove().catch(()=>{})
  return {deleted:true}
}

exports.main=async(event={})=>{
  try{
    await ensureCollection()
    const owner=cloud.getWXContext().OPENID
    if(!owner)throw new Error('WECHAT_IDENTITY_REQUIRED')
    const action=clean(event.action,40)
    if(action==='getProfile')return {success:true,result:await getProfile(owner)}
    if(action==='saveProfile')return {success:true,result:await saveProfile(owner,event)}
    if(action==='deleteProfile')return {success:true,result:await deleteProfile(owner)}
    return {success:false,error:'UNKNOWN_ACTION'}
  }catch(err){
    console.error('[accountProfile]',err)
    return {success:false,error:err&&err.message?err.message:'ACCOUNT_PROFILE_FAILED'}
  }
}
