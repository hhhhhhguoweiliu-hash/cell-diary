function generateRecord(input){
  if(!input) return ''
  return `AI实验记录：\n${input}\n\n根据你的描述，已整理为培养观察记录。建议继续结合显微图像、培养条件和实验目的进行人工判断。`
}

function summarize(records=[]){
  if(!records.length) return {
    text:'暂无历史记录，开始记录后AI将帮助总结细胞变化趋势。',
    count:0,
    averageConfluence:0,
    operations:[]
  }

  const recent=records.slice(0,10)
  const count=recent.length
  const valid=recent.filter(r=>Number(r.confluence)>0)
  const averageConfluence=valid.length?Math.round(valid.reduce((a,b)=>a+Number(b.confluence||0),0)/valid.length):0
  const operations=[...new Set(recent.map(r=>r.operation).filter(Boolean))].slice(0,5)
  const latest=recent[0]

  return {
    text:`过去${count}条观察记录中，平均汇合度约${averageConfluence}%。最近一次操作为${latest.operation||'观察'}，主要记录操作包括：${operations.join('、')||'暂无'}。建议继续积累历史数据，以建立个人细胞状态基准。`,
    count,
    averageConfluence,
    operations
  }
}

function buildPrompt(record){
  if(!record) return ''
  return `细胞：${record.cellName||''}\n代数：${record.passage||''}\n条件：${record.condition||''}\n汇合度：${record.confluence||0}%\n操作：${record.operation||''}\n备注：${record.note||''}`
}

module.exports={generateRecord,summarize,buildPrompt}
