function generateRecord(input){
  if(!input) return ''
  return `AI实验记录：${input}\n\n根据你的描述，已整理为培养观察记录。建议继续结合显微图像和实验条件进行人工判断。`
}

function summarize(records=[]){
  if(!records.length) return '暂无历史记录，开始记录后AI将帮助总结细胞变化趋势。'
  const count=records.length
  const latest=records[0]
  return `近期共有${count}条观察记录。最近一次记录${latest.operation||'观察'}，当前记录将用于后续细胞成长趋势分析。`
}

module.exports={generateRecord,summarize}
