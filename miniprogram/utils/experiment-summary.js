const recordOperations=require('./record-operations')

function buildSummary(cell, records){
  const list=Array.isArray(records)?records:[]
  const values=list.filter(r=>r.confluence!==null&&r.confluence!==undefined&&r.confluence!=='').map(r=>Number(r.confluence)).filter(Number.isFinite)
  const first=values.length?values[values.length-1]:null
  const last=values.length?values[0]:null
  const keyRecords=list.filter(r=>r.isKey)
  return {
    cellName:cell.displayName||cell.alias||cell.name||'-',
    days:cell.startedAt&&list.length?`${list.length}次记录`:'-',
    recordCount:list.length,
    status:({good:'记录者标记良好',watch:'记录者标记观察',bad:'记录者标记异常'})[list[0]&&list[0].score]||'尚未评级',
    confluence:first!==null&&last!==null?`${first}% → ${last}%`:'暂无数据',
    keyEvents:keyRecords.slice(0,3).map(r=>recordOperations.operationText(r)||r.note||'关键记录'),
    tags:[...new Set(list.flatMap(r=>Array.isArray(r.tags)?r.tags:[]))].slice(0,5)
  }
}
module.exports={buildSummary}
