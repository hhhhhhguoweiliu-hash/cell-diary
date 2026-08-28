const cloud=require('wx-server-sdk')

cloud.init({env:cloud.DYNAMIC_CURRENT_ENV})

function clean(value,max=2400){return String(value==null?'':value).trim().slice(0,max)}
function errCodeOf(value){return Number(value&&((value.errCode!==undefined?value.errCode:value.errcode))||0)}
function rejected(errCode){return Number(errCode)===87014}

async function checkText(event={}){
  const content=clean(event.content)
  if(!content)return {success:true,suggest:'pass',skipped:true,kind:'text'}
  try{
    const result=await cloud.openapi.security.msgSecCheck({content})
    const errCode=errCodeOf(result)
    if(rejected(errCode))return {success:false,error:'CONTENT_SECURITY_REJECTED',suggest:'risky',kind:'text'}
    if(errCode!==0)return {success:false,error:'CONTENT_SECURITY_UNAVAILABLE',errCode,kind:'text'}
    return {success:true,suggest:'pass',errCode:0,kind:'text'}
  }catch(err){
    const errCode=errCodeOf(err)
    if(rejected(errCode))return {success:false,error:'CONTENT_SECURITY_REJECTED',suggest:'risky',kind:'text'}
    console.error('[contentCheck] msgSecCheck failed',err)
    return {success:false,error:'CONTENT_SECURITY_UNAVAILABLE',errCode,kind:'text'}
  }
}

async function checkMedia(event={}){
  const fileID=clean(event.fileID,1000)
  if(!fileID)return {success:false,error:'MEDIA_FILE_REQUIRED',kind:'media'}
  const scene=Math.min(4,Math.max(1,Number(event.scene||2)))
  try{
    // mediaCheckAsync itself only accepts the job and returns a trace id; it does not
    // synchronously tell us whether the image passed. For release gating we therefore
    // run the platform's synchronous image check first, then also submit the same
    // published image to mediaCheckAsync so our UGC declaration matches the platform API.
    const downloaded=await cloud.downloadFile({fileID})
    const buffer=downloaded&&downloaded.fileContent
    if(!buffer)throw new Error('MEDIA_DOWNLOAD_FAILED')
    const syncResult=await cloud.openapi.security.imgSecCheck({media:{contentType:'image/png',value:buffer}})
    const syncCode=errCodeOf(syncResult)
    if(rejected(syncCode))return {success:false,error:'MEDIA_SECURITY_REJECTED',suggest:'risky',kind:'media'}
    if(syncCode!==0)return {success:false,error:'MEDIA_SECURITY_UNAVAILABLE',errCode:syncCode,kind:'media'}

    const temp=await cloud.getTempFileURL({fileList:[fileID]})
    const item=temp&&temp.fileList&&temp.fileList[0]
    const mediaUrl=item&&(item.tempFileURL||item.download_url)||''
    if(!mediaUrl)throw new Error('MEDIA_URL_UNAVAILABLE')
    const openid=cloud.getWXContext().OPENID||''
    const asyncResult=await cloud.openapi.security.mediaCheckAsync({
      mediaUrl,
      mediaType:2,
      version:2,
      scene,
      openid
    })
    const asyncCode=errCodeOf(asyncResult)
    if(asyncCode!==0)return {success:false,error:'MEDIA_SECURITY_UNAVAILABLE',errCode:asyncCode,kind:'media'}
    return {
      success:true,
      suggest:'pass',
      kind:'media',
      synchronousGate:'imgSecCheck',
      asyncSubmitted:true,
      traceId:clean(asyncResult&&((asyncResult.traceId!==undefined?asyncResult.traceId:asyncResult.trace_id)),200)
    }
  }catch(err){
    const errCode=errCodeOf(err)
    if(rejected(errCode))return {success:false,error:'MEDIA_SECURITY_REJECTED',suggest:'risky',kind:'media'}
    console.error('[contentCheck] media security failed',err)
    return {success:false,error:'MEDIA_SECURITY_UNAVAILABLE',errCode,detail:clean(err&&(err.errMsg||err.message),300),kind:'media'}
  }
}

exports.main=async(event={})=>{
  if(event.action==='media')return checkMedia(event)
  return checkText(event)
}
