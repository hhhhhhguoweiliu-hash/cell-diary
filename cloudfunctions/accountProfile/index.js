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
function maskPhone(phone){const p=clean(phone,30);return p.length>=7?`${p.slice(0,3)}****${p.slice(-4)}`:''}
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
  if(!raw)return {linked:false,phoneLinked:false}
  return {
    linked:true,
    userId:clean(raw.userId,80),
    nickname:clean(raw.nickname,40),
    avatarFileID:clean(raw.avatarFileID,1000),
    phoneLinked:!!clean(raw.phoneNumber,30),
    phoneMasked:maskPhone(raw.phoneNumber),
    profileVersion:Number(raw.profileVersion||2),
    clientCreatedAt:Number(raw.clientCreatedAt||0),
    clientUpdatedAt:Number(raw.clientUpdatedAt||0)
  }
}
async function getRaw(owner){
  try{return (await db.collection(PROFILES).doc(profileDocId(owner)).get()).data||null}catch(err){return null}
}
async function getProfile(owner){return safeProfile(await getRaw(owner))}
async function ensureProfile(owner){
  const old=await getRaw(owner)
  if(old)return old
  const clientNow=now()
  const data={ownerOpenId:owner,userId:randomUserId(),nickname:'',avatarFileID:'',phoneNumber:'',countryCode:'',profileVersion:2,clientCreatedAt:clientNow,clientUpdatedAt:clientNow,createdAt:db.serverDate(),updatedAt:db.serverDate()}
  await db.collection(PROFILES).doc(profileDocId(owner)).set({data})
  return data
}
async function bindPhone(owner,event){
  const code=clean(event.code,256)
  if(!code)throw new Error('PHONE_AUTH_CODE_REQUIRED')
  let phoneResult
  try{phoneResult=await cloud.openapi.phonenumber.getPhoneNumber({code})}
  catch(err){
    const detail=clean(err&&((err.errMsg||err.message||err.code||'')),240)
    throw new Error(detail?`PHONE_AUTH_FAILED:${detail}`:'PHONE_AUTH_FAILED')
  }
  const info=phoneResult&&phoneResult.phoneInfo||{}
  const phone=clean(info.purePhoneNumber||info.phoneNumber,30)
  if(!phone)throw new Error('PHONE_NUMBER_EMPTY')
  const old=await ensureProfile(owner)
  const clientNow=now()
  const data=Object.assign({},old,{phoneNumber:phone,countryCode:clean(info.countryCode,8),profileVersion:2,clientUpdatedAt:clientNow,updatedAt:db.serverDate()})
  await db.collection(PROFILES).doc(profileDocId(owner)).set({data})
  return safeProfile(data)
}
async function saveProfile(owner,event){
  const nickname=clean(event.nickname,40)
  if(!nickname)throw new Error('ACCOUNT_NICKNAME_REQUIRED')
  const avatarFileID=clean(event.avatarFileID,1000)
  const old=await ensureProfile(owner)
  const clientNow=now()
  const data=Object.assign({},old,{nickname,avatarFileID,profileVersion:2,clientUpdatedAt:clientNow,updatedAt:db.serverDate()})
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
    if(action==='bindPhone')return {success:true,result:await bindPhone(owner,event)}
    if(action==='saveProfile')return {success:true,result:await saveProfile(owner,event)}
    if(action==='deleteProfile')return {success:true,result:await deleteProfile(owner)}
    return {success:false,error:'UNKNOWN_ACTION'}
  }catch(err){
    console.error('[accountProfile]',err)
    return {success:false,error:err&&err.message?err.message:'ACCOUNT_PROFILE_FAILED'}
  }
}
