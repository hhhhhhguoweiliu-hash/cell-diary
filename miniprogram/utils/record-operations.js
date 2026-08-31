const NO_OPERATION='无操作'

function cleanText(value,max=120){return String(value==null?'':value).trim().slice(0,max)}

function normalizeOperations(source){
  const input=source&&Array.isArray(source.operations)?source.operations:(source&&source.operation?[source.operation]:[])
  const result=[]
  input.forEach(item=>{
    const label=cleanText(item&&typeof item==='object'?item.type:item,80)
    if(label&&!result.includes(label))result.push(label)
  })
  const meaningful=result.filter(x=>x!==NO_OPERATION)
  return meaningful.length?meaningful:[NO_OPERATION]
}

function operationText(source,separator=' → '){return normalizeOperations(source).join(separator)}
function hasOperation(source,label){return normalizeOperations(source).includes(label)}

function normalizePlating(source){
  const p=source&&source.plating&&typeof source.plating==='object'?source.plating:(source||{})
  const wells=[]
  ;(Array.isArray(p.wells)?p.wells:[]).forEach(item=>{
    const label=cleanText(item,12).toUpperCase()
    if(label&&!wells.includes(label))wells.push(label)
  })
  return {
    plateId:cleanText(p.plateId,80),
    plateFormat:cleanText(p.plateFormat,40),
    customPlateFormat:cleanText(p.customPlateFormat,40),
    wells,
    seedingDensity:cleanText(p.seedingDensity,80),
    volume:cleanText(p.volume,80)
  }
}

function effectivePlateFormat(source){
  const p=normalizePlating(source)
  return p.plateFormat==='其他'?(p.customPlateFormat||'其他'):p.plateFormat
}

function platingText(source){
  const p=normalizePlating(source)
  const parts=[]
  if(p.plateId)parts.push(`孔板 ${p.plateId}`)
  const format=effectivePlateFormat(p)
  if(format)parts.push(format)
  if(p.wells.length)parts.push(p.wells.join('、'))
  return parts.join(' · ')
}

function buildWellLabels(format){
  const layouts={
    '6孔板':[2,3],
    '12孔板':[3,4],
    '24孔板':[4,6],
    '48孔板':[6,8],
    '96孔板':[8,12]
  }
  const layout=layouts[format]
  if(!layout)return []
  const [rowCount,columnCount]=layout,labels=[]
  for(let row=0;row<rowCount;row++)for(let column=1;column<=columnCount;column++)labels.push(`${String.fromCharCode(65+row)}${column}`)
  return labels
}

module.exports={NO_OPERATION,normalizeOperations,operationText,hasOperation,normalizePlating,effectivePlateFormat,platingText,buildWellLabels}
