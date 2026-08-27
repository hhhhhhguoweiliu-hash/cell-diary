const ENV_ID='cloud1-d7gshvnkrf026e713'
const PENDING_KEY='cell_diary_sync_pending_v2'
const helpHistory=require('./help-history')
let flushTimer=null
let flushing=false

function clone(value){return value?JSON.parse(JSON.stringify(value)):value}
function getPending(){return wx.getStorageSync(PENDING_KEY)||[]}
function setPending(items){wx.setStorageSync(PENDING_KEY,items.slice(-200))}
function available(){return !!(wx.cloud&&getApp&&getApp().globalData&&getApp().globalData.cloudAvailable)}
function call(action,data={}){
  if(!wx.cloud)return Promise.reject(new Error('CLOUD_UNAVAILABLE'))
  return wx.cloud.callFunction({name:'syncDiary',data:Object.assign({action},data)}).then(res=>{
    const result=res&&res.result||{}
    if(!result.success)throw new Error(result.error||'SYNC_FAILED')
    return result.result
  })
}
function sanitizeImageMeta(items){return (Array.isArray(items)?items:[]).map(item=>({favorite:!!(item&&item.favorite),note:String(item&&item.note||'').trim(),cloudFileID:String(item&&item.cloudFileID||''),cloudSize:Number(item&&item.cloudSize||0),cloudUploadedAt:Number(item&&item.cloudUploadedAt||0)}))}
function sanitizeCell(cell){const x=clone(cell)||{};delete x.images;return x}
function sanitizeRecord(record){const x=clone(record)||{};x.imageCount=Array.isArray(x.images)?x.images.length:Number(x.imageCount||0);delete x.images;x.imageMeta=sanitizeImageMeta(x.imageMeta);return x}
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
  if(m.op==='upsert'&&m.doc&&m.doc.id){
    const next=pending.filter(x=>!(x.op==='upsert'&&x.entity===m.entity&&x.doc&&x.doc.id===m.doc.id));next.push(m);setPending(next)
  }else{pending.push(m);setPending(pending)}
  scheduleFlush()
}
function scheduleFlush(){if(flushTimer)clearTimeout(flushTimer);flushTimer=setTimeout(()=>flush().catch(()=>{}),900)}
async function flush(){
  if(flushing||!available())return {sent:0,pending:getPending().length}
  const pending=getPending();if(!pending.length)return {sent:0,pending:0}
  flushing=true
  const batch=pending.slice(0,40)
  try{
    await call('batchMutate',{mutations:batch})
    setPending(getPending().slice(batch.length))
    if(getPending().length)scheduleFlush()
    return {sent:batch.length,pending:getPending().length}
  }finally{flushing=false}
}
async function seed(cells,records){return call('seed',{cells:(cells||[]).map(sanitizeCell),records:(records||[]).map(sanitizeRecord)})}
async function createPairCode(){return call('createPairCode')}
async function getUsage(){return call('usage')}
function fileSize(filePath){return new Promise((resolve,reject)=>wx.getFileInfo({filePath,success:r=>resolve(Number(r.size||0)),fail:reject}))}
function extension(filePath){const m=String(filePath||'').toLowerCase().match(/\.([a-z0-9]+)(?:\?|$)/);const ext=m&&m[1]||'jpg';return ['jpg','jpeg','png','webp'].includes(ext)?ext:'jpg'}
function compressImage(filePath){
  if(!wx.compressImage)return Promise.reject(new Error('IMAGE_COMPRESSION_UNAVAILABLE'))
  return new Promise((resolve,reject)=>wx.compressImage({src:filePath,quality:80,success:r=>r&&r.tempFilePath?resolve(r.tempFilePath):reject(new Error('IMAGE_COMPRESSION_FAILED')),fail:reject}))
}
async function uploadRecordImage({recordId,index,filePath,variant='direct'}){
  if(!recordId||!filePath)throw new Error('IMAGE_UPLOAD_INPUT_REQUIRED')
  const normalizedVariant=variant==='compressed'?'compressed':'direct'
  const uploadPath=normalizedVariant==='compressed'?await compressImage(filePath):filePath
  const size=await fileSize(uploadPath)
  const quota=await call('quotaCheck',{size})
  if(!quota.allowed)throw new Error('CLOUD_STORAGE_QUOTA_EXCEEDED')
  const cloudPath=`cell-diary-images/${recordId}/${index}_${normalizedVariant}_${Date.now()}.${extension(uploadPath)}`
  const uploaded=await new Promise((resolve,reject)=>wx.cloud.uploadFile({cloudPath,filePath:uploadPath,success:resolve,fail:reject}))
  if(!uploaded||!uploaded.fileID)throw new Error('CLOUD_IMAGE_UPLOAD_FAILED')
  try{
    const meta=await call('registerImage',{recordId,index,fileID:uploaded.fileID,size})
    return Object.assign({},meta,{cloudVariant:normalizedVariant})
  }catch(err){try{await wx.cloud.deleteFile({fileList:[uploaded.fileID]})}catch(cleanErr){}throw err}
}
async function removeCloudImage({recordId,index}){return call('removeCloudImage',{recordId,index})}
async function downloadSnapshot(){return call('snapshot')}

async function createLab({name,displayName}){return call('createLab',{name,displayName})}
async function joinLab({joinCode,displayName}){return call('joinLab',{joinCode,displayName})}
async function myLabs(){return call('myLabs')}
async function labDetail(labId){return call('labDetail',{labId})}
async function listLabHelp(labId){return call('listLabHelp',{labId})}
async function publishHelpCase(payload){
  const input=payload||{},result=await call('publishHelpCase',input)
  if(result&&result.helpCaseId){
    helpHistory.add({
      helpCaseId:result.helpCaseId,shareToken:result.shareToken||'',question:input.question||'',
      category:input.category||'image_review',cellName:input.context&&input.context.cellName||'',labId:result.labId||'',createdAt:Date.now()
    })
  }
  return result
}
async function assignHelpCaseToLab({helpCaseId,labId}){
  const result=await call('assignHelpCaseToLab',{helpCaseId,labId})
  helpHistory.update(helpCaseId,{labId:labId||''})
  return result
}
async function updateHelpCase(payload){
  const input=payload||{},result=await call('updateHelpCase',input)
  if(input.helpCaseId)helpHistory.update(input.helpCaseId,{category:input.category||'image_review',question:input.question||'',cellName:input.context&&input.context.cellName||''})
  return result
}
async function updateHelpPoster({helpCaseId,posterFileID}){return call('updateHelpPoster',{helpCaseId,posterFileID})}
async function getHelpCase({helpCaseId,shareToken}){return call('getHelpCase',{helpCaseId,shareToken})}
async function addHelpFeedback(payload){return call('addHelpFeedback',payload||{})}
async function resolveHelpCase(payload){
  const input=payload||{},result=await call('resolveHelpCase',input)
  if(input.helpCaseId)helpHistory.update(input.helpCaseId,{resolved:true,resolvedAt:Date.now(),outcome:input.outcome||''})
  return result
}
async function deleteHelpCase({helpCaseId}){
  const result=await call('deleteHelpCase',{helpCaseId})
  if(helpCaseId)helpHistory.remove(helpCaseId)
  return result
}

module.exports={
  ENV_ID,available,queueMutation,flush,seed,createPairCode,getUsage,uploadRecordImage,removeCloudImage,downloadSnapshot,sanitizeCell,sanitizeRecord,
  createLab,joinLab,myLabs,labDetail,listLabHelp,publishHelpCase,assignHelpCaseToLab,updateHelpCase,updateHelpPoster,getHelpCase,addHelpFeedback,resolveHelpCase,deleteHelpCase
}
