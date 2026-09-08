const ENV_ID='cloud1-d7gshvnkrf026e713'
const PENDING_KEY='cell_diary_sync_pending_v2'
const CONSENT_KEY='cell_diary_cloud_consent_v1'
const IMAGE_CONSENT_KEY='cell_diary_image_sync_consent_v1'
const helpHistory=require('./help-history')
let flushTimer=null
let flushing=false

function clone(value){return value?JSON.parse(JSON.stringify(value)):value}
function getPending(){return wx.getStorageSync(PENDING_KEY)||[]}
function setPending(items){wx.setStorageSync(PENDING_KEY,items.slice(-200))}
function hasConsent(){return wx.getStorageSync(CONSENT_KEY)===true}
function hasImageConsent(){return wx.getStorageSync(IMAGE_CONSENT_KEY)===true}
function setConsent(enabled){
  wx.setStorageSync(CONSENT_KEY,!!enabled)
  if(!enabled)wx.setStorageSync(IMAGE_CONSENT_KEY,false)
  try{
    if(getApp&&getApp().globalData){
      const data=getApp().globalData
      data.cloudConsent=!!enabled
      data.cloudAvailable=!!enabled&&!!data.cloudInitialized
    }
  }catch(err){}
  if(enabled)scheduleFlush()
  return !!enabled
}
function setImageConsent(enabled){wx.setStorageSync(IMAGE_CONSENT_KEY,!!enabled);return !!enabled}
function cloudReady(){return !!(wx.cloud&&getApp&&getApp().globalData&&getApp().globalData.cloudInitialized)}
function available(){return cloudReady()&&hasConsent()}
function requirePrivacyAuthorization(){
  if(typeof wx.requirePrivacyAuthorize!=='function')return Promise.resolve(true)
  return new Promise((resolve,reject)=>wx.requirePrivacyAuthorize({success:()=>resolve(true),fail:reject}))
}
function directCall(action,data={}){
  if(!wx.cloud)return Promise.reject(new Error('CLOUD_UNAVAILABLE'))
  return wx.cloud.callFunction({name:'syncDiary',data:Object.assign({action},data)}).then(res=>{
    const result=res&&res.result||{}
    if(!result.success)throw new Error(result.error||'SYNC_FAILED')
    return result.result
  })
}
async function serverUsage(){return directCall('usage',{})}
function applyServerConsent(usage){
  const textEnabled=!!(usage&&usage.textSyncConsent),imageEnabled=textEnabled&&!!(usage&&usage.imageSyncConsent)
  setConsent(textEnabled);setImageConsent(imageEnabled)
  return usage
}
async function syncServerPreferences(overrides={}){
  const current=await serverUsage().catch(()=>({}))
  const textSync=overrides.textSync===undefined?!!current.textSyncConsent:!!overrides.textSync
  const imageSync=overrides.imageSync===undefined?!!current.imageSyncConsent:!!overrides.imageSync
  return directCall('setSyncPreferences',{textSync,imageSync:textSync&&imageSync})
}
async function requestConsent(){
  try{
    const usage=await serverUsage()
    if(usage&&usage.textSyncConsent){applyServerConsent(usage);return true}
    if(hasConsent())setConsent(false)
  }catch(err){
    if(hasConsent())return true
  }
  return new Promise((resolve,reject)=>{
    wx.showModal({
      title:'启用文字云同步？',
      content:'显微日记默认本地使用。只有你明确同意后，Cell / Record 的文字与数值才会按当前微信身份免费同步到云端，并可在关联的网页端读取。这个授权不包含图片。',
      confirmText:'同意同步',cancelText:'仅本地',
      success:async r=>{
        if(!r.confirm)return reject(new Error('CLOUD_CONSENT_REQUIRED'))
        try{const usage=await syncServerPreferences({textSync:true});applyServerConsent(usage);resolve(true)}
        catch(err){setConsent(false);reject(err)}
      },fail:reject
    })
  })
}
async function requestImageConsent(){
  await requestConsent()
  try{
    const usage=await serverUsage()
    if(usage&&usage.imageSyncConsent){applyServerConsent(usage);return true}
    if(hasImageConsent())setImageConsent(false)
  }catch(err){
    if(hasImageConsent())return true
  }
  return new Promise((resolve,reject)=>wx.showModal({
    title:'允许图片云同步？',
    content:'图片默认只留在本机。只有你主动选择图片、明确同意图片同步，并且账号拥有有效云空间额度时才会上传。购买空间本身不会自动开启这个授权。',
    confirmText:'同意上传',cancelText:'不上传',
    success:async r=>{
      if(!r.confirm)return reject(new Error('IMAGE_SYNC_CONSENT_REQUIRED'))
      try{const usage=await syncServerPreferences({textSync:true,imageSync:true});applyServerConsent(usage);resolve(true)}
      catch(err){setImageConsent(false);reject(err)}
    },fail:reject
  }))
}
async function revokeTextSync(){
  try{await syncServerPreferences({textSync:false,imageSync:false})}finally{setImageConsent(false);setConsent(false)}
}
async function revokeImageSync(){
  try{await syncServerPreferences({imageSync:false})}finally{setImageConsent(false)}
}
function consentGate(prompt){return hasConsent()?Promise.resolve(true):(prompt?requestConsent():Promise.reject(new Error('CLOUD_CONSENT_REQUIRED')))}
function call(action,data={},options={}){
  const prompt=options.prompt!==false
  return consentGate(prompt).then(()=>directCall(action,data)).catch(err=>{
    const code=String(err&&err.message||'')
    if(code==='TEXT_SYNC_CONSENT_REQUIRED')setConsent(false)
    if(code==='IMAGE_SYNC_CONSENT_REQUIRED')setImageConsent(false)
    throw err
  })
}
async function checkText(items,scene=2){
  const content=(Array.isArray(items)?items:[items]).map(x=>String(x==null?'':x).trim()).filter(Boolean).join('\n').slice(0,2400)
  if(!content)return {skipped:true}
  await requestConsent()
  const res=await wx.cloud.callFunction({name:'contentCheck',data:{content,scene}})
  const result=res&&res.result||{}
  if(!result.success)throw new Error(result.error||'CONTENT_SECURITY_FAILED')
  if(result.suggest&&result.suggest!=='pass')throw new Error('CONTENT_SECURITY_REJECTED')
  return result
}
function sanitizeImageMeta(items){return (Array.isArray(items)?items:[]).map(item=>({favorite:!!(item&&item.favorite),note:String(item&&item.note||'').trim(),cloudFileID:String(item&&item.cloudFileID||''),cloudSize:Number(item&&item.cloudSize||0),cloudUploadedAt:Number(item&&item.cloudUploadedAt||0)}))}
function sanitizeTiffFiles(items){return (Array.isArray(items)?items:[]).map(item=>({id:String(item&&item.id||''),name:String(item&&item.name||'TIFF'),size:Number(item&&item.size||0),width:Number(item&&item.width||0),height:Number(item&&item.height||0),pageCount:Number(item&&item.pageCount||1),bitsPerSample:String(item&&item.bitsPerSample||''),compression:Number(item&&item.compression||0),compressionText:String(item&&item.compressionText||''),samplesPerPixel:Number(item&&item.samplesPerPixel||0)}))}
function sanitizeCell(cell){const x=clone(cell)||{};delete x.images;return x}
function sanitizeRecord(record){const x=clone(record)||{};x.imageCount=Array.isArray(x.images)?x.images.length:Number(x.imageCount||0);delete x.images;x.imageMeta=sanitizeImageMeta(x.imageMeta);x.tiffFiles=sanitizeTiffFiles(x.tiffFiles);return x}
function normalizeMutation(m){
  if(!m)return null
  if(m.op==='clearAll')return {op:'clearAll',entity:'record'}
  const entity=m.entity==='cell'?'cell':'record'
  if(m.op==='delete')return {entity,op:'delete',id:String(m.id||'')}
  return {entity,op:'upsert',doc:entity==='cell'?sanitizeCell(m.doc):sanitizeRecord(m.doc)}
}
function queueMutation(mutation){
  const m=normalizeMutation(mutation);if(!m)return
  const pending=getPending()
  if(m.op==='upsert'&&m.doc&&m.doc.id){const next=pending.filter(x=>!(x.op==='upsert'&&x.entity===m.entity&&x.doc&&x.doc.id===m.doc.id));next.push(m);setPending(next)}
  else{pending.push(m);setPending(pending)}
  if(hasConsent())scheduleFlush()
}
function scheduleFlush(){if(flushTimer)clearTimeout(flushTimer);flushTimer=setTimeout(()=>flush().catch(()=>{}),900)}
async function flush(){
  if(flushing||!available())return {sent:0,pending:getPending().length}
  const pending=getPending();if(!pending.length)return {sent:0,pending:0}
  flushing=true
  const batch=pending.slice(0,40)
  try{await call('batchMutate',{mutations:batch},{prompt:false});setPending(getPending().slice(batch.length));if(getPending().length)scheduleFlush();return {sent:batch.length,pending:getPending().length}}
  finally{flushing=false}
}
async function seed(cells,records){return call('seed',{cells:(cells||[]).map(sanitizeCell),records:(records||[]).map(sanitizeRecord)})}
async function createPairCode(){return call('createPairCode')}
async function getUsage(){
  try{return applyServerConsent(await serverUsage())}
  catch(err){
    if(!hasConsent())return {usedBytes:0,quotaBytes:0,remainingBytes:0,plan:'free-text',planActive:false,textSyncConsent:false,imageSyncConsent:false,aiVisionConsent:false}
    throw err
  }
}
function fileSize(filePath){return new Promise((resolve,reject)=>wx.getFileInfo({filePath,success:r=>resolve(Number(r.size||0)),fail:reject}))}
function extension(filePath){const m=String(filePath||'').toLowerCase().match(/\.([a-z0-9]+)(?:\?|$)/);const ext=m&&m[1]||'jpg';return ['jpg','jpeg','png','webp'].includes(ext)?ext:'jpg'}
function compressImage(filePath){
  if(!wx.compressImage)return Promise.reject(new Error('IMAGE_COMPRESSION_UNAVAILABLE'))
  return new Promise((resolve,reject)=>wx.compressImage({src:filePath,quality:80,success:r=>r&&r.tempFilePath?resolve(r.tempFilePath):reject(new Error('IMAGE_COMPRESSION_FAILED')),fail:reject}))
}
async function uploadRecordImage({recordId,index,filePath,variant='direct'}){
  if(!recordId||!filePath)throw new Error('IMAGE_UPLOAD_INPUT_REQUIRED')
  await requestImageConsent()
  const normalizedVariant=variant==='compressed'?'compressed':'direct'
  const uploadPath=normalizedVariant==='compressed'?await compressImage(filePath):filePath
  const size=await fileSize(uploadPath)
  const quota=await call('quotaCheck',{size})
  if(!quota.allowed)throw new Error(quota.reason||'CLOUD_STORAGE_QUOTA_EXCEEDED')
  const cloudPath=`cell-diary-images/${recordId}/${index}_${normalizedVariant}_${Date.now()}.${extension(uploadPath)}`
  const uploaded=await new Promise((resolve,reject)=>wx.cloud.uploadFile({cloudPath,filePath:uploadPath,success:resolve,fail:reject}))
  if(!uploaded||!uploaded.fileID)throw new Error('CLOUD_IMAGE_UPLOAD_FAILED')
  try{const meta=await call('registerImage',{recordId,index,fileID:uploaded.fileID,size});return Object.assign({},meta,{cloudVariant:normalizedVariant})}
  catch(err){try{await wx.cloud.deleteFile({fileList:[uploaded.fileID]})}catch(cleanErr){}throw err}
}
async function removeCloudImage({recordId,index}){return call('removeCloudImage',{recordId,index})}
async function downloadSnapshot(){return call('snapshot')}

async function createLab({name,displayName}){await checkText([name,displayName],3);return call('createLab',{name,displayName})}
async function joinLab({joinCode,displayName}){await checkText(displayName,1);return call('joinLab',{joinCode,displayName})}
async function myLabs(){return call('myLabs')}
async function labDetail(labId){return call('labDetail',{labId})}
async function listLabHelp(labId){return call('listLabHelp',{labId})}
async function publishHelpCase(payload){
  const input=payload||{};await checkText([input.question,input.context&&input.context.note,input.context&&input.context.cellName],3)
  const result=await call('publishHelpCase',input)
  if(result&&result.helpCaseId)helpHistory.add({helpCaseId:result.helpCaseId,shareToken:result.shareToken||'',question:input.question||'',category:input.category||'image_review',cellName:input.context&&input.context.cellName||'',labId:result.labId||'',createdAt:Date.now()})
  return result
}
async function assignHelpCaseToLab({helpCaseId,labId}){const result=await call('assignHelpCaseToLab',{helpCaseId,labId});helpHistory.update(helpCaseId,{labId:labId||''});return result}
async function updateHelpCase(payload){
  const input=payload||{};await checkText([input.question,input.context&&input.context.note,input.context&&input.context.cellName],3)
  const result=await call('updateHelpCase',input);if(input.helpCaseId)helpHistory.update(input.helpCaseId,{category:input.category||'image_review',question:input.question||'',cellName:input.context&&input.context.cellName||''});return result
}
async function updateHelpPoster({helpCaseId,posterFileID}){return call('updateHelpPoster',{helpCaseId,posterFileID})}
async function getHelpCase({helpCaseId,shareToken}){return call('getHelpCase',{helpCaseId,shareToken})}
async function addHelpFeedback(payload){const input=payload||{};await checkText([input.note].concat(Array.isArray(input.suggestions)?input.suggestions:[]),2);return call('addHelpFeedback',input)}
async function resolveHelpCase(payload){const input=payload||{};await checkText([input.outcome,input.actionTaken],2);const result=await call('resolveHelpCase',input);if(input.helpCaseId)helpHistory.update(input.helpCaseId,{resolved:true,resolvedAt:Date.now(),outcome:input.outcome||''});return result}
async function deleteHelpCase({helpCaseId}){const result=await call('deleteHelpCase',{helpCaseId});if(helpCaseId)helpHistory.remove(helpCaseId);return result}

module.exports={
  ENV_ID,CONSENT_KEY,IMAGE_CONSENT_KEY,hasConsent,setConsent,hasImageConsent,setImageConsent,requestConsent,requestImageConsent,revokeTextSync,revokeImageSync,syncServerPreferences,available,queueMutation,flush,seed,createPairCode,getUsage,uploadRecordImage,removeCloudImage,downloadSnapshot,sanitizeCell,sanitizeRecord,
  createLab,joinLab,myLabs,labDetail,listLabHelp,publishHelpCase,assignHelpCaseToLab,updateHelpCase,updateHelpPoster,getHelpCase,addHelpFeedback,resolveHelpCase,deleteHelpCase,checkText
}
