const cloud=require('wx-server-sdk')
const {formatChinaTime}=require('./time')
cloud.init({env:cloud.DYNAMIC_CURRENT_ENV})
const db=cloud.database(),_=db.command,COLLECTION='cell_diary_reminders_v1'
const VERSION=4
const CURRENT_TEMPLATE={
  templateId:'ORW29UTQDRjKULCZu7d3zvVfQjNhkPhxi4SyBZV4tPM',
  fieldProject:'thing21',
  fieldTime:'time11',
  fieldContent:'thing1',
  fieldTask:'thing20'
}
const LEGACY_TEMPLATE={
  templateId:'neGrOhtI2yPJLMVecO6Fsga1ktQdf9LvHn8Qj5vm-2Q',
  fieldAction:'thing12',
  fieldTime:'time33',
  fieldCell:'thing24'
}
function cfg(){return {
  templateId:String(process.env.REMINDER_TEMPLATE_ID||CURRENT_TEMPLATE.templateId),
  configVersion:VERSION,
  fieldProject:String(process.env.REMINDER_FIELD_PROJECT||process.env.REMINDER_FIELD_CELL||CURRENT_TEMPLATE.fieldProject),
  fieldTime:String(process.env.REMINDER_FIELD_TIME||CURRENT_TEMPLATE.fieldTime),
  fieldContent:String(process.env.REMINDER_FIELD_CONTENT||CURRENT_TEMPLATE.fieldContent),
  fieldTask:String(process.env.REMINDER_FIELD_TASK||process.env.REMINDER_FIELD_ACTION||CURRENT_TEMPLATE.fieldTask)
}}
function clean(v,n){return String(v||'').trim().slice(0,n)}
function miniProgramState(v){const value=String(v||'');return ['developer','trial','formal'].includes(value)?value:'formal'}
async function ensure(){try{await db.createCollection(COLLECTION)}catch(e){}}
function templateForRecord(r,c){
  if(String(r&&r.templateId||'')===LEGACY_TEMPLATE.templateId)return Object.assign({legacy:true},LEGACY_TEMPLATE)
  return Object.assign({legacy:false},c,{templateId:String(r&&r.templateId||c.templateId)})
}
async function sendDue(){
  const c=cfg();if(!c.templateId)return {ok:false,error:'REMINDER_TEMPLATE_NOT_CONFIGURED'}
  await ensure();const now=Date.now();const due=(await db.collection(COLLECTION).where({status:'pending',scheduledAt:_.lte(now)}).limit(50).get()).data||[]
  let sent=0,failed=0
  for(const r of due){
    try{
      // Claim only a still-pending row; overlapping timers must not both send it.
      const claimed=await db.collection(COLLECTION).where({_id:r._id,status:'pending',scheduledAt:r.scheduledAt}).update({data:{status:'sending',updatedAt:Date.now()}})
      if(!claimed||!claimed.stats||!claimed.stats.updated)continue
      const spec=templateForRecord(r,c),data={}
      if(spec.legacy){
        data[spec.fieldAction]={value:clean(r.actionType,20)||'查看细胞'}
        data[spec.fieldTime]={value:formatChinaTime(r.scheduledAt)}
        data[spec.fieldCell]={value:clean(r.cellName,20)||'显微日记'}
      }else{
        data[spec.fieldProject]={value:clean(r.cellName,20)||'显微日记'}
        data[spec.fieldTime]={value:formatChinaTime(r.scheduledAt)}
        data[spec.fieldContent]={value:'请按计划完成本次细胞培养操作'}
        data[spec.fieldTask]={value:clean(r.actionType,20)||'查看细胞'}
      }
      await cloud.openapi.subscribeMessage.send({touser:r.owner,page:`pages/cell/cell?id=${encodeURIComponent(r.cellId)}`,templateId:spec.templateId,data,miniprogramState:miniProgramState(r.miniprogramState),lang:'zh_CN'})
      await db.collection(COLLECTION).doc(r._id).update({data:{status:'sent',sentAt:Date.now(),updatedAt:Date.now(),lastError:'',lastErrorCode:''}});sent++
    }catch(e){
      failed++;const attempts=Number(r.attempts||0)+1
      const errorMessage=clean(e&&e.errMsg||e&&e.message||e,300),errorCode=clean(e&&e.errCode||'',40)
      await db.collection(COLLECTION).doc(r._id).update({data:{status:attempts>=3?'failed':'pending',attempts,lastError:errorMessage,lastErrorCode:errorCode,updatedAt:Date.now(),scheduledAt:attempts>=3?r.scheduledAt:Date.now()+15*60*1000}}).catch(()=>{})
    }
  }
  return {ok:true,checked:due.length,sent,failed}
}
exports.main=async(event={})=>{
  const action=event.action||''
  const owner=cloud.getWXContext().OPENID
  if(!action||action==='sendDue'){
    if(owner||event.Type!=='Timer'||event.TriggerName!=='reminder-every-5-min')return {ok:false,error:'TIMER_REQUIRED'}
    return sendDue()
  }
  if(action==='getConfig'){const c=cfg();return {ok:true,templateId:c.templateId,configVersion:c.configVersion}}
  if(!owner)return {ok:false,error:'OPENID_REQUIRED'}
  await ensure()
  if(action==='getByCell'){
    const rows=(await db.collection(COLLECTION).where({owner,cellId:clean(event.cellId,100),status:_.in(['pending','sending'])}).orderBy('updatedAt','desc').limit(1).get()).data||[]
    return {ok:true,reminder:rows[0]||null}
  }
  if(action==='cancelByCell'){
    await db.collection(COLLECTION).where({owner,cellId:clean(event.cellId,100),status:_.in(['pending','sending'])}).update({data:{status:'cancelled',cancelledAt:Date.now(),updatedAt:Date.now()}})
    return {ok:true}
  }
  if(action==='upsert'){
    const c=cfg(),cellId=clean(event.cellId,100),recordId=clean(event.recordId,100),actionType=clean(event.actionType,40),scheduledAt=Number(event.scheduledAt)
    if(!c.templateId)return {ok:false,error:'REMINDER_TEMPLATE_NOT_CONFIGURED'}
    if(!cellId||!recordId||!actionType||!Number.isFinite(scheduledAt)||scheduledAt<=Date.now())return {ok:false,error:'INVALID_REMINDER'}
    await db.collection(COLLECTION).where({owner,cellId,status:_.in(['pending','sending'])}).update({data:{status:'superseded',updatedAt:Date.now()}})
    const now=Date.now(),doc={owner,cellId,cellName:clean(event.cellName,80),recordId,actionType,scheduledAt,status:'pending',templateId:c.templateId,configVersion:Number(event.configVersion||VERSION),miniprogramState:miniProgramState(event.miniprogramState),attempts:0,lastError:'',lastErrorCode:'',createdAt:now,updatedAt:now}
    const added=await db.collection(COLLECTION).add({data:doc});return {ok:true,id:added._id,miniprogramState:doc.miniprogramState}
  }
  return {ok:false,error:'UNKNOWN_ACTION'}
}
