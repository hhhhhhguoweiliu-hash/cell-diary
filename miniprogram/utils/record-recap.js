const operations=require('./record-operations')
const fmt=require('./format')
const scoreText={good:'记录者标记良好',watch:'记录者标记观察',bad:'记录者标记异常'}
function ordered(records){return (Array.isArray(records)?records:[]).filter(r=>Number.isFinite(Number(r.createdAt))).slice().sort((a,b)=>b.createdAt-a.createdAt)}
function recentOperations(records){
  const list=ordered(records)
  return ['换液','传代','加药','冻存'].map(operation=>{
    const record=list.find(r=>operations.hasOperation(r,operation))
    return {operation,recordId:record&&record.id||'',time:record?fmt.formatDateTime(record.createdAt):'暂无记录'}
  })
}
function buildRecap(cell,records){
  const list=ordered(records).slice(0,5),latest=list[0]
  const lines=[`【求助 / 交接摘要】${cell.name||'未命名细胞'}`,'范围：最近 5 条已保存记录；遗漏的操作不会自动补全。']
  if(!latest)return lines.concat('还没有观察记录。').join('\n')
  lines.push(`最近记录：${fmt.formatDateTime(latest.createdAt)}`,`代次：${latest.passage||'未填写'}；培养条件：${latest.condition||'未填写'}`)
  for(const record of list.slice().reverse()){
    const value=record.confluence,confluence=value!==null&&value!==undefined&&value!==''&&Number.isFinite(Number(value))?`${value}%`:'未填写'
    lines.push(`${fmt.formatDateTime(record.createdAt)}｜${operations.operationText(record)}｜汇合度 ${confluence}｜${scoreText[record.score]||'未评级'}`)
  }
  lines.push('我希望讨论 / 需要交接的事：','（请补充你的问题、实际做法和后续结果）','注：以上是记录摘要，不能据此确定异常原因。','—— 显微日记')
  return lines.join('\n')
}
module.exports={recentOperations,buildRecap}
