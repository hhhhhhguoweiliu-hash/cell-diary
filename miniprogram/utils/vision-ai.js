const FUNCTION_NAME='analyzeMicroscope'
const MAX_IMAGE_BYTES=10*1024*1024
const recordOperations=require('./record-operations')

function getAccessStatus(){
  // 本地只判断入口可用性；余额与权限由云函数强制校验。
  return {allowed:true,mode:'server-metered',remaining:null}
}

function isAvailable(){
  return !!(typeof wx!=='undefined'&&wx.cloud&&typeof wx.cloud.uploadFile==='function'&&typeof wx.cloud.callFunction==='function')
}

function extension(filePath){
  const match=String(filePath||'').match(/\.([a-zA-Z0-9]+)(?:\?|$)/)
  const ext=match?match[1].toLowerCase():'jpg'
  return ['jpg','jpeg','png','webp'].includes(ext)?ext:'jpg'
}

function getFileSize(filePath){
  return new Promise((resolve,reject)=>{
    if(typeof wx.getFileInfo!=='function'){resolve(null);return}
    wx.getFileInfo({filePath,success:r=>resolve(Number(r.size||0)),fail:reject})
  })
}

function compactContext(cell,form){
  // AI 看图时故意不发送当前表单里的人工汇合度、人工形态和总体状态，
  // 避免默认值或先验判断对视觉模型产生锚定偏差。分析完成后再与人工值比较。
  return {
    contextPolicy:'image-first-no-human-visual-judgement',
    cell:{
      name:cell&&cell.name||'',
      alias:cell&&cell.alias||'',
      passage:form&&form.passage||cell&&cell.passage||'',
      condition:form&&form.condition||cell&&cell.condition||'',
      medium:form&&form.medium||cell&&cell.medium||'',
      experimentGroup:form&&form.experimentGroup||cell&&cell.experimentGroup||''
    },
    record:{
      operation:form?recordOperations.operationText(form):'',
      note:form&&form.note||'',
      tags:form&&Array.isArray(form.tags)?form.tags:[]
    }
  }
}

async function analyzeImage({filePath,cell,form}={}){
  if(!filePath)throw new Error('IMAGE_REQUIRED')
  if(!isAvailable())throw new Error('CLOUD_UNAVAILABLE')
  const access=getAccessStatus()
  if(!access.allowed)throw new Error('VISION_QUOTA_EXCEEDED')

  const size=await getFileSize(filePath).catch(()=>null)
  if(size!==null&&size>MAX_IMAGE_BYTES)throw new Error('IMAGE_TOO_LARGE')

  const accessCall=await wx.cloud.callFunction({name:FUNCTION_NAME,data:{action:'uploadAccess'}})
  const accessResult=accessCall&&accessCall.result
  if(!accessResult||!accessResult.success)throw new Error(accessResult&&accessResult.error||'AI_ACCESS_FAILED')
  const cloudPath=accessResult.uploadPrefix+Date.now()+'_'+Math.random().toString(36).slice(2,8)+'.'+extension(filePath)
  const upload=await wx.cloud.uploadFile({cloudPath,filePath})
  if(!upload||!upload.fileID)throw new Error('IMAGE_UPLOAD_FAILED')

  try{
    const call=await wx.cloud.callFunction({
      name:FUNCTION_NAME,
      data:{fileID:upload.fileID,context:compactContext(cell,form)}
    })
    const result=call&&call.result
    if(!result||!result.success)throw new Error(result&&result.error||'VISION_ANALYZE_FAILED')
    return result
  }catch(err){
    // 云函数正常情况下会删除临时上传；若函数没有执行成功，客户端再尝试清理一次。
    try{await wx.cloud.deleteFile({fileList:[upload.fileID]})}catch(cleanErr){}
    throw err
  }
}

module.exports={FUNCTION_NAME,MAX_IMAGE_BYTES,getAccessStatus,isAvailable,analyzeImage}
