const cloud=require('wx-server-sdk')
cloud.init({env:cloud.DYNAMIC_CURRENT_ENV})
const db=cloud.database(),_=db.command,COLLECTION='cell_diary_reminders_v1'
const VERSION=2
const APPROVED_TEMPLATE={
  templateId:'neGrOhtI2yPJLMVecO6Fsga1ktQdf9LvHn8Qj5vm-2Q',
  fieldAction:'thing12',
  fieldTime:'time33',
  fieldCell:'thing24'
}
const TEMPLATE_SEARCH_WEIGHTS={提醒:8,任务:7,日程:7,待办:7,操作:7,实验:6,到期:6,通知:3,事项:4,服务:1}
const TEMPLATE_SEARCH_PENALTIES={订单:8,付款:8,支付:8,物流:8,配送:8,退款:8,审核:5,审批:5,会议:4,课程:4,活动:3,营销:8,优惠:8,责任人:4,委派:4}
function cfg(){return {
  templateId:String(process.env.REMINDER_TEMPLATE_ID||APPROVED_TEMPLATE.templateId),
  configVersion:VERSION,
  fieldAction:String(process.env.REMINDER_FIELD_ACTION||APPROVED_TEMPLATE.fieldAction),
  fieldTime:String(process.env.REMINDER_FIELD_TIME||APPROVED_TEMPLATE.fieldTime),
  fieldCell:String(process.env.REMINDER_FIELD_CELL||APPROVED_TEMPLATE.fieldCell)
}}
function clean(v,n){return String(v||'').trim().slice(0,n)}
function miniProgramState(v){const value=String(v||'');return ['developer','trial','formal'].includes(value)?value:'formal'}
function fmt(ts){const d=new Date(Number(ts));const p=n=>String(n).padStart(2,'0');return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`}
async function ensure(){try{await db.createCollection(COLLECTION)}catch(e){}}
function searchTerms(value){
  const custom=String(value||'').split(/[\s,，、/]+/).map(x=>x.trim()).filter(Boolean)
  return custom.length?custom:Object.keys(TEMPLATE_SEARCH_WEIGHTS)
}
function scoreTemplate(item,terms){
  const title=String(item&&item.title||'')
  let score=Number(item&&item.type)===2?6:-8
  for(const term of terms){if(title.includes(term))score+=TEMPLATE_SEARCH_WEIGHTS[term]||5}
  for(const [term,penalty] of Object.entries(TEMPLATE_SEARCH_PENALTIES)){if(title.includes(term))score-=penalty}
  return score
}
async function queryPublicTemplates(event={}){
  const categoryResult=await cloud.openapi.subscribeMessage.getCategory({})
  const categories=Array.isArray(categoryResult&&categoryResult.data)?categoryResult.data:[]
  const categoryIds=categories.map(item=>String(item.id||'')).filter(Boolean).join(',')
  if(!categoryIds)return {ok:false,error:'NO_SUBSCRIBE_CATEGORY',categories}
  const all=[],seen=new Set();let start=0,total=0
  do{
    const page=await cloud.openapi.subscribeMessage.getPubTemplateTitleList({ids:categoryIds,start,limit:30})
    const rows=Array.isArray(page&&page.data)?page.data:[]
    total=Math.max(total,Number(page&&page.count||0))
    for(const item of rows){const key=String(item&&item.tid||'');if(key&&!seen.has(key)){seen.add(key);all.push(item)}}
    if(!rows.length)break
    start+=rows.length
  }while(start<total&&start<1200)
  const terms=searchTerms(event.query)
  const maxCandidates=Math.max(1,Math.min(20,Number(event.limit||15)))
  const ranked=all.map(item=>Object.assign({},item,{score:scoreTemplate(item,terms)}))
    .filter(item=>Number(item.type)===2&&terms.some(term=>String(item.title||'').includes(term)))
    .sort((a,b)=>b.score-a.score||String(a.title||'').localeCompare(String(b.title||'')))
  const candidates=[]
  for(const item of ranked.slice(0,maxCandidates)){
    try{
      const detail=await cloud.openapi.subscribeMessage.getPubTemplateKeyWordsById({tid:String(item.tid)})
      candidates.push(Object.assign({},item,{keywords:Array.isArray(detail&&detail.data)?detail.data:[]}))
    }catch(e){
      candidates.push(Object.assign({},item,{keywords:[],keywordError:clean(e&&e.errMsg||e&&e.message||e,200)}))
    }
  }
  return {ok:true,categories,categoryIds,totalCount:all.length,reportedCount:total,matchedCount:ranked.length,queryTerms:terms,candidates}
}
async function sendDue(){
  const c=cfg();if(!c.templateId)return {ok:false,error:'REMINDER_TEMPLATE_NOT_CONFIGURED'}
  await ensure();const now=Date.now();const due=(await db.collection(COLLECTION).where({status:'pending',scheduledAt:_.lte(now)}).limit(50).get()).data||[]
  let sent=0,failed=0
  for(const r of due){
    try{
      const claimed=await db.collection(COLLECTION).doc(r._id).update({data:{status:'sending',updatedAt:Date.now()}})
      if(!claimed||!claimed.stats||!claimed.stats.updated)continue
      const data={};data[c.fieldAction]={value:clean(r.actionType,20)||'查看细胞'};data[c.fieldTime]={value:fmt(r.scheduledAt)};data[c.fieldCell]={value:clean(r.cellName,20)||'显微日记'}
      await cloud.openapi.subscribeMessage.send({touser:r.owner,page:`pages/cell/cell?id=${encodeURIComponent(r.cellId)}`,templateId:c.templateId,data,miniprogramState:miniProgramState(r.miniprogramState),lang:'zh_CN'})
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
  if(!action)return sendDue()
  if(action==='getConfig'){const c=cfg();return {ok:true,templateId:c.templateId,configVersion:c.configVersion}}
  if(action==='queryPublicTemplates')return queryPublicTemplates(event)
  const owner=cloud.getWXContext().OPENID;if(!owner)return {ok:false,error:'OPENID_REQUIRED'}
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
  if(action==='sendDue')return sendDue()
  return {ok:false,error:'UNKNOWN_ACTION'}
}
