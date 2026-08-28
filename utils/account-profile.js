const PROFILE_CACHE_KEY='cell_diary_account_profile_v1'
const PROFILE_LINKED_KEY='cell_diary_account_linked_v1'

function cloudReady(){return !!(wx.cloud&&getApp&&getApp().globalData&&getApp().globalData.cloudInitialized)}
function errorText(err,fallback='ACCOUNT_PROFILE_FAILED'){
  return String(err&&(err.errMsg||err.message||err.code||err.errCode)||fallback)
}
function requirePrivacyAuthorization(){
  if(typeof wx.requirePrivacyAuthorize!=='function')return Promise.resolve(true)
  return new Promise((resolve,reject)=>wx.requirePrivacyAuthorize({success:()=>resolve(true),fail:err=>reject(new Error(errorText(err,'PRIVACY_AUTH_FAILED')))}))
}
function getCachedProfile(){return wx.getStorageSync(PROFILE_CACHE_KEY)||null}
function isLinked(){return wx.getStorageSync(PROFILE_LINKED_KEY)===true}
function cacheProfile(profile){
  if(profile&&profile.linked){wx.setStorageSync(PROFILE_CACHE_KEY,profile);wx.setStorageSync(PROFILE_LINKED_KEY,true)}
  else{wx.removeStorageSync(PROFILE_CACHE_KEY);wx.removeStorageSync(PROFILE_LINKED_KEY)}
  return profile
}
function clearLocalProfile(){cacheProfile(null)}
async function accountCall(action,data={}){
  if(!cloudReady())throw new Error('ACCOUNT_CLOUD_UNAVAILABLE')
  await requirePrivacyAuthorization()
  let res
  try{res=await wx.cloud.callFunction({name:'accountProfile',data:Object.assign({action},data)})}
  catch(err){throw new Error(errorText(err,'ACCOUNT_CLOUD_CALL_FAILED'))}
  const result=res&&res.result||{}
  if(!result.success)throw new Error(result.error||'ACCOUNT_PROFILE_FAILED')
  return result.result
}
async function bindPhone(code){
  const token=String(code||'').trim()
  if(!token)throw new Error('PHONE_AUTH_CANCELLED')
  const profile=await accountCall('bindPhone',{code:token})
  if(profile&&profile.linked)cacheProfile(profile)
  return profile
}
async function checkNickname(nickname){
  const content=String(nickname||'').trim().slice(0,80)
  if(!content)return
  await requirePrivacyAuthorization()
  let res
  try{res=await wx.cloud.callFunction({name:'contentCheck',data:{content,scene:1}})}catch(err){throw new Error(errorText(err,'CONTENT_SECURITY_FAILED'))}
  const result=res&&res.result||{}
  if(!result.success)throw new Error(result.error||'CONTENT_SECURITY_FAILED')
  if(result.suggest&&result.suggest!=='pass')throw new Error('CONTENT_SECURITY_REJECTED')
}
function extension(filePath){
  const match=String(filePath||'').toLowerCase().match(/\.([a-z0-9]+)(?:\?|$)/)
  const ext=match&&match[1]||'jpg'
  return ['jpg','jpeg','png','webp'].includes(ext)?ext:'jpg'
}
async function uploadAvatar(filePath){
  if(!filePath)return ''
  await requirePrivacyAuthorization()
  if(String(filePath).startsWith('cloud://'))return filePath
  const cloudPath=`cell-diary-profiles/avatar_${Date.now()}_${Math.random().toString(36).slice(2,8)}.${extension(filePath)}`
  const uploaded=await new Promise((resolve,reject)=>wx.cloud.uploadFile({cloudPath,filePath,success:resolve,fail:err=>reject(new Error(errorText(err,'ACCOUNT_AVATAR_UPLOAD_FAILED')))}))
  if(!uploaded||!uploaded.fileID)throw new Error('ACCOUNT_AVATAR_UPLOAD_FAILED')
  return uploaded.fileID
}
async function getProfile(){
  const profile=await accountCall('getProfile')
  if(profile&&profile.linked)cacheProfile(profile)
  return profile||{linked:false,phoneLinked:false}
}
async function saveProfile({nickname,avatarPath='',avatarFileID=''}){
  const cleanNickname=String(nickname||'').trim().slice(0,40)
  if(!cleanNickname)throw new Error('ACCOUNT_NICKNAME_REQUIRED')
  await checkNickname(cleanNickname)
  let newAvatarFileID=String(avatarFileID||'')
  let uploadedHere=false
  if(avatarPath&&avatarPath!==avatarFileID&&!String(avatarPath).startsWith('cloud://')){
    newAvatarFileID=await uploadAvatar(avatarPath);uploadedHere=true
  }
  try{
    const profile=await accountCall('saveProfile',{nickname:cleanNickname,avatarFileID:newAvatarFileID})
    cacheProfile(profile)
    return profile
  }catch(err){
    if(uploadedHere&&newAvatarFileID){try{await wx.cloud.deleteFile({fileList:[newAvatarFileID]})}catch(cleanErr){}}
    throw err
  }
}
async function deleteProfile(){
  const result=await accountCall('deleteProfile')
  clearLocalProfile()
  return result
}

module.exports={PROFILE_CACHE_KEY,PROFILE_LINKED_KEY,isLinked,getCachedProfile,cacheProfile,clearLocalProfile,getProfile,bindPhone,saveProfile,deleteProfile,requirePrivacyAuthorization,errorText}
