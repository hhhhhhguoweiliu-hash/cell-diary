const ONLINE_PROVIDER='CloudBase DeepSeek'
const ONLINE_MODEL='deepseek-v4-flash-202605'
const recordOperations=require('./record-operations')

function generateRecord(input){
  if(!input)return ''
  return `【整理后的记录】\n${input}\n\n【辅助提示】\n当前为本地兜底整理。请结合显微图像、培养条件和实验目的进行人工复核。`
}

function summarize(records=[]){
  if(!records.length)return {text:'暂无历史记录，开始记录后AI将帮助总结细胞变化趋势。',count:0,averageConfluence:0,operations:[]}
  const recent=records.slice(0,10)
  const count=recent.length
  const valid=recent.filter(r=>Number(r.confluence)>0)
  const averageConfluence=valid.length?Math.round(valid.reduce((a,b)=>a+Number(b.confluence||0),0)/valid.length):0
  const operations=[...new Set(recent.reduce((all,r)=>all.concat(recordOperations.normalizeOperations(r)),[]).filter(x=>x!=='无操作'))].slice(0,5)
  const latest=recent[0]
  return {
    text:`过去${count}条观察记录中，平均汇合度约${averageConfluence}%。最近一次操作为${recordOperations.operationText(latest)||'观察'}，主要记录操作包括：${operations.join('、')||'暂无'}。建议继续积累历史数据，以建立个人细胞状态基准。`,
    count,averageConfluence,operations
  }
}

function buildPrompt(record){
  if(!record)return ''
  return `细胞：${record.cellName||''}\n代数：${record.passage||''}\n条件：${record.condition||''}\n汇合度：${record.confluence||0}%\n操作：${recordOperations.operationText(record)}\n备注：${record.note||''}`
}

function getOnlineStatus(){
  const available=typeof wx!=='undefined'&&wx.cloud&&wx.cloud.extend&&wx.cloud.extend.AI&&typeof wx.cloud.extend.AI.createModel==='function'
  return {available:!!available,provider:ONLINE_PROVIDER,model:ONLINE_MODEL}
}

function compactCell(cell){
  if(!cell)return null
  return {
    name:cell.name||'',alias:cell.alias||'',passage:cell.passage||'',condition:cell.condition||'',
    vessel:cell.vessel||'',medium:cell.medium||'',experimentGroup:cell.experimentGroup||''
  }
}

function compactHistory(records=[]){
  return records.slice(0,6).map(r=>({
    time:r.createdAt||'',confluence:r.confluence,morphology:r.morphology||'',operation:recordOperations.operationText(r),
    score:r.score||'',note:r.note||'',tags:Array.isArray(r.tags)?r.tags.slice(0,5):[]
  }))
}

function buildOnlineMessages(input,cell,records=[]){
  const system=[
    '你是“细胞日记本”的AI科研记录助手，服务于细胞培养科研人员。',
    '你的任务是把用户的碎片化描述整理成简洁、可核对、方便以后复盘的细胞培养记录。',
    '只使用用户输入和提供的历史记录中的事实；不要补造数值、实验条件、结论或文献。',
    '可以结合历史记录做轻量趋势提示，但证据不足时必须明确说“信息不足”。',
    '不要做污染诊断、医学诊断、确定性实验成败判断，也不要替代实验室SOP。',
    '输出中文纯文本，不使用Markdown表格。固定使用两个标题：【整理后的记录】和【辅助提示】。',
    '整理后的记录尽量包含已知的细胞、代次、条件、汇合度、形态、操作和备注；未知项不要硬填。',
    '辅助提示控制在1-3句，强调需要人工复核。整体尽量短。'
  ].join('\n')
  const context={cell:compactCell(cell),recentHistory:compactHistory(records)}
  const user=`用户今天的原始记录：\n${input}\n\n当前细胞与最近历史（仅供上下文，不要杜撰）：\n${JSON.stringify(context)}`
  return [{role:'system',content:system},{role:'user',content:user}]
}

async function generateRecordOnline(input,{cell=null,records=[],onChunk}={}){
  const status=getOnlineStatus()
  if(!status.available)throw new Error('CLOUDBASE_AI_UNAVAILABLE')
  const model=wx.cloud.extend.AI.createModel('cloudbase')
  const res=await model.streamText({data:{model:ONLINE_MODEL,messages:buildOnlineMessages(input,cell,records)}})
  let text=''
  for await(const chunk of res.textStream){
    text+=String(chunk||'')
    if(typeof onChunk==='function')onChunk(text)
  }
  text=text.trim()
  if(!text)throw new Error('EMPTY_AI_RESPONSE')
  return {text,provider:ONLINE_PROVIDER,model:ONLINE_MODEL}
}

module.exports={
  generateRecord,summarize,buildPrompt,getOnlineStatus,generateRecordOnline,
  ONLINE_PROVIDER,ONLINE_MODEL
}
