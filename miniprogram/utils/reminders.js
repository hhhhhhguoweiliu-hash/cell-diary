function call(data){
  return new Promise((resolve,reject)=>{
    if(!wx.cloud||typeof wx.cloud.callFunction!=='function'){reject(new Error('CLOUD_UNAVAILABLE'));return}
    wx.cloud.callFunction({name:'reminderService',data,success:r=>resolve(r.result||{}),fail:reject})
  })
}
function combineLocal(date,time){
  const dm=String(date||'').match(/^(\d{4})-(\d{2})-(\d{2})$/),tm=String(time||'').match(/^(\d{2}):(\d{2})$/)
  if(!dm||!tm)return NaN
  return new Date(Number(dm[1]),Number(dm[2])-1,Number(dm[3]),Number(tm[1]),Number(tm[2]),0,0).getTime()
}
async function getConfig(){return call({action:'getConfig'})}
async function requestSubscription(){
  const cfg=await getConfig()
  const templateId=String(cfg.templateId||'')
  if(!templateId)return {accepted:false,reason:'not_configured',templateId:'',configVersion:Number(cfg.configVersion||1)}
  if(typeof wx.requestSubscribeMessage!=='function')throw new Error('SUBSCRIBE_API_UNAVAILABLE')
  const res=await new Promise((resolve,reject)=>wx.requestSubscribeMessage({tmplIds:[templateId],success:resolve,fail:reject}))
  return {accepted:res&&res[templateId]==='accept',reason:res&&res[templateId]||'unknown',templateId,configVersion:Number(cfg.configVersion||1)}
}
async function upsert(input){
  const scheduledAt=combineLocal(input.date,input.time)
  if(!Number.isFinite(scheduledAt)||scheduledAt<=Date.now())throw new Error('REMINDER_TIME_INVALID')
  const result=await call({action:'upsert',cellId:input.cell&&input.cell.id,cellName:input.cell&&(input.cell.alias||input.cell.name),recordId:input.record&&input.record.id,actionType:input.actionType,scheduledAt,templateId:input.templateId,configVersion:Number(input.configVersion||1)})
  if(!result.ok)throw new Error(result.error||'REMINDER_UPSERT_FAILED')
  return result
}
async function cancelByCell(cellId){const result=await call({action:'cancelByCell',cellId});if(result&&result.ok===false)throw new Error(result.error||'REMINDER_CANCEL_FAILED');return result}
async function getByCell(cellId){return call({action:'getByCell',cellId})}
function friendlyError(err){
  const msg=String(err&&err.message||err&&err.errMsg||'')
  if(msg.includes('REMINDER_TIME_INVALID'))return '提醒时间需要晚于现在。'
  if(msg.includes('SUBSCRIBE_API_UNAVAILABLE'))return '当前微信版本暂不支持订阅提醒，请升级微信后重试。'
  if(msg.includes('CLOUD_UNAVAILABLE'))return '当前云服务不可用，实验记录仍会正常保存在本机。'
  return msg||'微信提醒暂时不可用；实验记录仍会正常保存。'
}
module.exports={combineLocal,getConfig,requestSubscription,upsert,cancelByCell,getByCell,friendlyError}
