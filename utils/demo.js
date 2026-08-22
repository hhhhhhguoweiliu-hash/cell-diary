const storage = require('./storage')

function loadDemo(){
  const exists = storage.getCells().some(c => c.isDemo)
  if(exists) return {created:false}

  const cell = storage.createCell({
    name:'ARPE-19',
    alias:'Demo 缺氧模型',
    passage:'18',
    vessel:'6孔板',
    condition:'缺氧处理',
    medium:'DMEM/F12',
    experimentGroup:'ARPE-19-Hypoxia-Demo',
    startedAt:'2026-08-01',
    nextActionType:'实验总结',
    nextActionDate:'2026-08-08',
    note:'这是细胞日记本体验数据，不用于科研分析。'
  })

  const cells = storage.getCells().map(c=>c.id===cell.id?Object.assign({},c,{isDemo:true}):c)
  storage.saveCells(cells)

  const records = [
    {
      passage:'18',
      condition:'正常培养',
      confluence:35,
      morphology:'细胞贴壁良好，形态均一',
      operation:'接种',
      score:'good',
      note:'Day 0 接种示例记录'
    },
    {
      passage:'18',
      condition:'正常培养',
      confluence:55,
      morphology:'细胞密度增加，状态稳定',
      operation:'换液',
      score:'good',
      note:'Day 1 换液示例记录'
    },
    {
      passage:'18',
      condition:'缺氧处理',
      confluence:75,
      morphology:'细胞密度增加，观察处理后状态变化',
      operation:'缺氧处理',
      score:'watch',
      note:'Day 3 缺氧处理观察示例记录'
    },
    {
      passage:'18',
      condition:'缺氧处理',
      confluence:82,
      morphology:'完成实验观察节点，建议结合对照分析',
      operation:'荧光观察',
      score:'watch',
      note:'Day 5 实验观察示例记录'
    }
  ]

  records.forEach(item=>storage.addObservation(cell.id,Object.assign({},item,{
    experimentGroup:'ARPE-19-Hypoxia-Demo'
  })))

  return {created:true}
}

module.exports={loadDemo}
