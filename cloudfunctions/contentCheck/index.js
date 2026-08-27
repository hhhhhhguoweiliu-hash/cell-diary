const cloud=require('wx-server-sdk')

cloud.init({env:cloud.DYNAMIC_CURRENT_ENV})

function clean(value,max=2400){return String(value==null?'':value).trim().slice(0,max)}
function errCodeOf(value){return Number(value&&((value.errCode!==undefined?value.errCode:value.errcode))||0)}

exports.main=async(event)=>{
  const content=clean(event&&event.content)
  if(!content)return {success:true,suggest:'pass',skipped:true}
  try{
    const result=await cloud.openapi.security.msgSecCheck({content})
    const errCode=errCodeOf(result)
    if(errCode===87014)return {success:false,error:'CONTENT_SECURITY_REJECTED',suggest:'risky'}
    if(errCode!==0)return {success:false,error:'CONTENT_SECURITY_UNAVAILABLE',errCode}
    return {success:true,suggest:'pass',errCode:0}
  }catch(err){
    const errCode=errCodeOf(err)
    if(errCode===87014)return {success:false,error:'CONTENT_SECURITY_REJECTED',suggest:'risky'}
    console.error('[contentCheck] msgSecCheck failed',err)
    return {success:false,error:'CONTENT_SECURITY_UNAVAILABLE',errCode}
  }
}
