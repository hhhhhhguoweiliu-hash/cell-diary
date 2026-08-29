const helpHistory=require('./help-history')

const NOTICE_PREFIX='cell_diary_shared_notice_v1_'

function errorText(err,fallback='SHARED_CLOUD_FAILED'){
  const raw=err&&(err.errMsg||err.message||err.code||err.errCode||err.errorCode)
  return String(raw||fallback)
}
function cloudReady(){return !!(wx.cloud&&getApp&&getApp().globalData&&getApp().globalData.cloudInitialized)}
function requirePrivacyAuthorization(){
  if(typeof wx.requirePrivacyAuthorize!=='function')return Promise.resolve(true)
  return new Promise((resolve,reject)=>wx.requirePrivacyAuthorize({
    success:()=>resolve(true),
    fail:err=>reject(new Error(`PRIVACY_AUTH_FAILED:${errorText(err,'微信隐私授权失败')}`))
  }))
}
function showPurposeNotice(key,title,content){
  if(wx.getStorageSync(`${NOTICE_PREFIX}${key}`)===true)return Promise.resolve(true)
  return requirePrivacyAuthorization().then(()=>new Promise((resolve,reject)=>{
    wx.showModal({
      title,content,confirmText:'同意继续',cancelText:'取消',
      success:r=>{if(r.confirm){wx.setStorageSync(`${NOTICE_PREFIX}${key}`,true);resolve(true)}else reject(new Error('SHARED_ACTION_CANCELLED'))},
      fail:err=>reject(new Error(`PURPOSE_NOTICE_FAILED:${errorText(err)}`))
    })
  }))
}
function rawCall(action,data={}){
  if(!cloudReady())return Promise.reject(new Error('CLOUD_RUNTIME_UNAVAILABLE'))
  return wx.cloud.callFunction({name:'syncDiary',data:Object.assign({action},data)}).catch(err=>{
    throw new Error(`SYNC_DIARY_CALL_FAILED:${errorText(err)}`)
  }).then(res=>{
    const result=res&&res.result||{}
    if(!result.success)throw new Error(result.error||'SHARED_CLOUD_FAILED')
    return result.result
  })
}
async function checkText(items,scene=2){
  const content=(Array.isArray(items)?items:[items]).map(x=>String(x==null?'':x).trim()).filter(Boolean).join('\n').slice(0,2400)
  if(!content)return {skipped:true}
  await requirePrivacyAuthorization()
  if(!cloudReady())throw new Error('CLOUD_RUNTIME_UNAVAILABLE')
  let res
  try{res=await wx.cloud.callFunction({name:'contentCheck',data:{content,scene}})}
  catch(err){throw new Error(`CONTENT_CHECK_CALL_FAILED:${errorText(err)}`)}
  const result=res&&res.result||{}
  if(!result.success)throw new Error(result.error||'CONTENT_SECURITY_FAILED')
  if(result.suggest&&result.suggest!=='pass')throw new Error('CONTENT_SECURITY_REJECTED')
  return result
}
async function checkMedia(fileID,scene=2){
  const cleanFileID=String(fileID||'').trim()
  if(!cleanFileID)return {skipped:true}
  await requirePrivacyAuthorization()
  if(!cloudReady())throw new Error('CLOUD_RUNTIME_UNAVAILABLE')
  let res
  try{res=await wx.cloud.callFunction({name:'contentCheck',data:{action:'media',fileID:cleanFileID,scene}})}
  catch(err){throw new Error(`MEDIA_CHECK_CALL_FAILED:${errorText(err)}`)}
  const result=res&&res.result||{}
  if(!result.success)throw new Error(result.error||'MEDIA_SECURITY_FAILED')
  if(result.suggest&&result.suggest!=='pass')throw new Error('MEDIA_SECURITY_REJECTED')
  return result
}
function requestHelpShareNotice(){
  return showPurposeNotice('help_share','准备可回复求助？','这一步只会把你当前这条求助所需的卡片、问题和必要培养上下文上传云端，用于让收到分享的人查看并回复。不会因此开启全部 Cell / Record 云同步，也不会上传其他记录或未选择图片。')
}
function requestHelpReplyNotice(){
  return showPurposeNotice('help_reply','提交这条建议？','你的判断、建议和填写的显示名会提交到这条 Help Case，供提问者查看并与后续 Outcome 一起沉淀。不会因此开启你的 Cell / Record 云同步。')
}
function requestLabNotice(){
  return showPurposeNotice('lab_membership','使用课题组功能？','创建或加入课题组会把课题组名称、你的组内显示名和成员关系保存到云端。不会自动公开或同步你的 Cell / Record。')
}
async function publishHelpCase(payload){
  const input=payload||{}
  await checkText([input.question,input.context&&input.context.note,input.context&&input.context.cellName],3)
  const result=await rawCall('publishHelpCase',input)
  if(result&&result.helpCaseId){
    helpHistory.add({helpCaseId:result.helpCaseId,shareToken:result.shareToken||'',question:input.question||'',category:input.category||'image_review',cellName:input.context&&input.context.cellName||'',labId:result.labId||'',createdAt:Date.now()})
  }
  return result
}
async function updateHelpCase(payload){
  const input=payload||{}
  await checkText([input.question,input.context&&input.context.note,input.context&&input.context.cellName],3)
  const result=await rawCall('updateHelpCase',input)
  if(input.helpCaseId)helpHistory.update(input.helpCaseId,{category:input.category||'image_review',question:input.question||'',cellName:input.context&&input.context.cellName||''})
  return result
}
async function getHelpCase(payload){return rawCall('getHelpCase',payload||{})}
async function addHelpFeedback(payload){
  await requestHelpReplyNotice()
  const input=payload||{}
  await checkText([input.displayName,input.note].concat(Array.isArray(input.suggestions)?input.suggestions:[]),2)
  return rawCall('addHelpFeedback',input)
}
async function resolveHelpCase(payload){
  const input=payload||{}
  await checkText([input.actualAction,input.outcomeNote],2)
  const result=await rawCall('resolveHelpCase',input)
  if(input.helpCaseId)helpHistory.update(input.helpCaseId,{
    resolved:true,
    resolvedAt:Date.now(),
    outcome:input.outcome||'',
    actualAction:String(input.actualAction||'').trim().slice(0,500),
    outcomeNote:String(input.outcomeNote||'').trim().slice(0,800)
  })
  return result
}
async function deleteHelpCase(payload){
  const input=payload||{}
  const result=await rawCall('deleteHelpCase',input)
  if(input.helpCaseId)helpHistory.remove(input.helpCaseId)
  return result
}
async function createLab({name,displayName}){await requestLabNotice();await checkText([name,displayName],3);return rawCall('createLab',{name,displayName})}
async function joinLab({joinCode,displayName}){await requestLabNotice();await checkText(displayName,1);return rawCall('joinLab',{joinCode,displayName})}
async function myLabs(){return rawCall('myLabs')}
async function labDetail(labId){return rawCall('labDetail',{labId})}
async function listLabHelp(labId){return rawCall('listLabHelp',{labId})}
async function assignHelpCaseToLab({helpCaseId,labId}){await requestLabNotice();const result=await rawCall('assignHelpCaseToLab',{helpCaseId,labId});helpHistory.update(helpCaseId,{labId:labId||''});return result}

module.exports={cloudReady,requirePrivacyAuthorization,requestHelpShareNotice,requestHelpReplyNotice,requestLabNotice,checkText,checkMedia,rawCall,publishHelpCase,updateHelpCase,getHelpCase,addHelpFeedback,resolveHelpCase,deleteHelpCase,createLab,joinLab,myLabs,labDetail,listLabHelp,assignHelpCaseToLab,errorText}
