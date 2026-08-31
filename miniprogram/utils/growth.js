const fmt=require('./format')
const recordOperations=require('./record-operations')

function clamp(value,min,max){return Math.min(max,Math.max(min,value))}
function avg(values){return values.length?values.reduce((sum,v)=>sum+v,0)/values.length:0}
function median(values){
  if(!values.length)return 0
  const sorted=values.slice().sort((a,b)=>a-b)
  const mid=Math.floor(sorted.length/2)
  return sorted.length%2?sorted[mid]:(sorted[mid-1]+sorted[mid])/2
}
function percentile(values,p){
  if(!values.length)return 0
  const sorted=values.slice().sort((a,b)=>a-b)
  const index=(sorted.length-1)*p
  const lower=Math.floor(index),upper=Math.ceil(index)
  if(lower===upper)return sorted[lower]
  const weight=index-lower
  return sorted[lower]*(1-weight)+sorted[upper]*weight
}
function validRecords(records=[]){
  return records.filter(r=>Number.isFinite(Number(r.confluence))&&Number(r.confluence)>=0&&Number(r.confluence)<=100)
}
function buildPoints(cell,records=[]){
  const sorted=validRecords(records).slice().sort((a,b)=>a.createdAt-b.createdAt)
  const fallbackStart=sorted.length?sorted[0].createdAt:Date.now()
  const start=cell&&cell.startedAt?cell.startedAt:fallbackStart
  return sorted.map(r=>{
    const day=Math.max(1,fmt.daysBetween(start,r.createdAt)+1)
    return {
      id:r.id,
      createdAt:r.createdAt,
      date:fmt.formatDate(r.createdAt),
      shortDate:fmt.shortDate(r.createdAt),
      day,
      label:`D${day}`,
      value:clamp(Number(r.confluence),0,100),
      operation:recordOperations.operationText(r)||'观察'
    }
  })
}
function buildStats(points=[]){
  if(!points.length)return {count:0,avg:0,min:0,max:0,latest:0,change:0,spanDays:0,dailyChange:null}
  const values=points.map(p=>p.value)
  const first=points[0],last=points[points.length-1]
  const spanDays=Math.max(0,last.day-first.day)
  const change=last.value-first.value
  return {
    count:points.length,
    avg:Math.round(avg(values)),
    min:Math.round(Math.min(...values)),
    max:Math.round(Math.max(...values)),
    latest:Math.round(last.value),
    change:Math.round(change),
    spanDays,
    dailyChange:spanDays>0?Math.round(change/spanDays*10)/10:null
  }
}
function buildBaseline(records=[]){
  const values=validRecords(records).map(r=>Number(r.confluence))
  if(values.length<3)return {ready:false,count:values.length,text:'至少累计 3 个同类历史观察节点后，才能形成个人参考区间。'}
  const mid=Math.round(median(values))
  const low=Math.round(percentile(values,.25))
  const high=Math.round(percentile(values,.75))
  return {ready:true,count:values.length,median:mid,low,high,text:`基于 ${values.length} 个同类历史节点，你的汇合度中位值为 ${mid}%，常见区间约 ${low}%–${high}%。`}
}
function compareLatest(points=[],baseline){
  if(!points.length||!baseline||!baseline.ready)return ''
  const latest=Math.round(points[points.length-1].value)
  if(latest<baseline.low)return `当前 ${latest}%，低于你的历史常见区间。建议结合培养天数、操作和显微图像一起判断。`
  if(latest>baseline.high)return `当前 ${latest}%，高于你的历史常见区间。若接近你的计划操作窗口，可结合实验安排决定下一步。`
  return `当前 ${latest}%，位于你的历史常见区间内。继续记录可以让个人基准更稳定。`
}

module.exports={buildPoints,buildStats,buildBaseline,compareLatest}
