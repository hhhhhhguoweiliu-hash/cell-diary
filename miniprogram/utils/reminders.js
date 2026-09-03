const TEMPLATE_ID='ORW29UTQDRjKULCZu7d3zvVfQjNhkPhxi4SyBZV4tPM'
const CONFIG_VERSION=4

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
function currentMiniProgramState(){
  try{
    const info=typeof wx.getAccountInfoSync==='function'?wx.getAccountInfoSync():null
    const env=String(info&&info.miniProgram&&info.miniProgram.envVersion||'').toLowerCase()
    if(env==='release')return 'formal'
    if(env==='trial')return 'trial'
    return 'developer'
  }catch(err){return 'developer'}
}
function getConfig(){return Promise.resolve({ok:true,templateId:TEMPLATE_ID,configVersion:CONFIG_VERSION})}
function requestSubscription(){
  if(!TEMPLATE_ID)return Promise.resolve({accepted:false,reason:'not_configured',templateId:'',configVersion:CONFIG_VERSION})
  if(typeof wx.requestSubscribeMessage!=='function')return Promise.reject(new Error('SUBSCRIBE_API_UNAVAILABLE'))
  return new Promise((resolve,reject)=>{
    wx.requestSubscribeMessage({
      tmplIds:[TEMPLATE_ID],
      success:res=>resolve({accepted:res&&res[TEMPLATE_ID]==='accept',reason:res&&res[TEMPLATE_ID]||'unknown',templateId:TEMPLATE_ID,configVersion:CONFIG_VERSION}),
      fail:reject
    })
  })
}
async function upsert(input){
  const scheduledAt=combineLocal(input.date,input.time)
  if(!Number.isFinite(scheduledAt)||scheduledAt<=Date.now())throw new Error('REMINDER_TIME_INVALID')
  const result=await call({action:'upsert',cellId:input.cell&&input.cell.id,cellName:input.cell&&(input.cell.alias||input.cell.name),recordId:input.record&&input.record.id,actionType:input.actionType,scheduledAt,templateId:input.templateId||TEMPLATE_ID,configVersion:Number(input.configVersion||CONFIG_VERSION),miniprogramState:input.miniprogramState||currentMiniProgramState()})
  if(!result.ok)throw new Error(result.error||'REMINDER_UPSERT_FAILED')
  return result
}
async function cancelByCell(cellId){const result=await call({action:'cancelByCell',cellId});if(result&&result.ok===false)throw new Error(result.error||'REMINDER_CANCEL_FAILED');return result}
async function getByCell(cellId){return call({action:'getByCell',cellId})}
function friendlyError(err){
  const msg=String(err&&err.message||err&&err.errMsg||'')
  if(msg.includes('REMINDER_TIME_INVALID'))return '提醒时间需要晚于现在。'
  if(msg.includes('can only be invoked by user TAP gesture'))return '请直接点击“开启微信提醒”按钮后授权。'
  if(msg.includes('SUBSCRIBE_API_UNAVAILABLE'))return '当前微信版本暂不支持订阅提醒，请升级微信后重试。'
  if(msg.includes('CLOUD_UNAVAILABLE'))return '当前云服务不可用，实验记录仍会正常保存在本机。'
  return msg||'微信提醒暂时不可用；实验记录仍会正常保存。'
}
module.exports={TEMPLATE_ID,CONFIG_VERSION,combineLocal,currentMiniProgramState,getConfig,requestSubscription,upsert,cancelByCell,getByCell,friendlyError}
