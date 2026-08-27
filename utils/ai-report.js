const recordOperations=require('./record-operations')

function validConfluence(records){
  return (Array.isArray(records)?records:[])
    .map(r=>Number(r&&r.confluence))
    .filter(v=>Number.isFinite(v)&&v>=0&&v<=100)
}

function buildGrowthReport(cell, records){
  const list=Array.isArray(records)?records:[]
  const values=validConfluence(list)
  const avg=values.length?Math.round(values.reduce((a,b)=>a+b,0)/values.length):0
  const max=values.length?Math.max(...values):0
  const latest=list[0]||{}

  return {
    title:`${cell&&cell.name?cell.name:'细胞'}成长报告`,
    records:list.length,
    averageConfluence:avg,
    highestConfluence:max,
    latestOperation:recordOperations.operationText(latest)||'暂无',
    summary:list.length
      ? `已有${list.length}次近期观察记录${values.length?`，平均汇合度${avg}%，最高${max}%`:''}。最近操作：${recordOperations.operationText(latest)||'观察'}。建议结合具体细胞批次、培养天数和显微图像继续判断。`
      : '暂无成长数据，开始记录后将生成趋势分析。'
  }
}

function generateGrowthReport(records){
  return buildGrowthReport(null,records).summary
}

module.exports={buildGrowthReport,generateGrowthReport}
