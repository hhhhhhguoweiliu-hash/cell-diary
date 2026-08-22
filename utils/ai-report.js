function buildGrowthReport(cell, records){
  const list=Array.isArray(records)?records:[]
  const values=list.map(r=>Number(r.confluence||0)).filter(v=>v>0)
  const avg=values.length?Math.round(values.reduce((a,b)=>a+b,0)/values.length):0
  const max=values.length?Math.max(...values):0
  const latest=list[0]||{}

  return {
    title:`${cell&&cell.name?cell.name:'细胞'}成长报告`,
    records:list.length,
    averageConfluence:avg,
    highestConfluence:max,
    latestOperation:latest.operation||'暂无',
    summary:list.length
      ? `该细胞已有${list.length}次观察记录，平均汇合度${avg}%，最高记录${max}%。建议继续积累数据，形成个人培养基准。`
      : '暂无成长数据，开始记录后将生成趋势分析。'
  }
}

module.exports={buildGrowthReport}
