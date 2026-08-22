const FUNCTION_NAME='analyzeMicroscope'

function getAccessStatus(){
  // Beta 阶段暂不限次。后续可在这里接每日额度、广告、邀请、积分和会员权益。
  return {allowed:true,mode:'beta-unlimited',remaining:null}
}

function isAvailable(){
  return !!(typeof wx!=='undefined'&&wx.cloud&&typeof wx.cloud.uploadFile==='function'&&typeof wx.cloud.callFunction==='function')
}

function extension(filePath){
  const match=String(filePath||'').match(/\.([a-zA-Z0-9]+)(?:\?|$)/)
  const ext=match?match[1].toLowerCase():'jpg'
  return ['jpg','jpeg','png','webp'].includes(ext)?ext:'jpg'
}

function compactContext(cell,form){
  return {
    cell:{
      name:cell&&cell.name||'',alias:cell&&cell.alias||'',passage:form&&form.passage||cell&&cell.passage||'',
      condition:form&&form.condition||cell&&cell.condition||'',medium:form&&form.medium||cell&&cell.medium||'',
      experimentGroup:form&&form.experimentGroup||cell&&cell.experimentGroup||''
    },
    record:{
      confluence:form&&form.confluence,
      morphology:form&&form.morphology||'',operation:form&&form.operation||'',note:form&&form.note||''
    }
  }
}

async function analyzeImage({filePath,cell,form}={}){
  if(!filePath)throw new Error('IMAGE_REQUIRED')
  if(!isAvailable())throw new Error('CLOUD_UNAVAILABLE')
  const access=getAccessStatus()
  if(!access.allowed)throw new Error('VISION_QUOTA_EXCEEDED')

  const cloudPath=`ai-inputs/${cell&&cell.id?cell.id:'unknown'}/${Date.now()}_${Math.random().toString(36).slice(2,8)}.${extension(filePath)}`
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

module.exports={FUNCTION_NAME,getAccessStatus,isAvailable,analyzeImage}
