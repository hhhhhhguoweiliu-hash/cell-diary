const storage = require('./storage')

function loadDemo(){
  const exists = storage.getCells().some(c => c.isDemo)
  if(exists) return {created:false}

  const now = Date.now()
  const cell = storage.createCell({
    name:'ARPE-19',
    alias:'Demo 缺氧模型',
    passage:'18',
    vessel:'6孔板',
    condition:'缺氧处理',
    medium:'DMEM/F12',
    experimentGroup:'ARPE-19-Hypoxia-Demo',
    startedAt:'2026-08-01',
    nextActionType:'观察记录',
    nextActionDate:'2026-08-08',
    note:'这是细胞日记本体验数据，不用于科研分析。'
  })

  const cells = storage.getCells().map(c=>c.id===cell.id?Object.assign({},c,{isDemo:true}):c)
  storage.saveCells(cells)

  storage.addObservation(cell.id,{
    passage:'18',
    condition:'正常培养',
    confluence:35,
    morphology:'细胞贴壁良好，形态均一',
    operation:'接种',
    score:'good',
    experimentGroup:'ARPE-19-Hypoxia-Demo',
    note:'Day 0 接种示例记录'
  })
  storage.addObservation(cell.id,{
    passage:'18',
    condition:'缺氧处理',
    confluence:75,
    morphology:'细胞密度增加，观察状态变化',
    operation:'缺氧处理',
    score:'watch',
    experimentGroup:'ARPE-19-Hypoxia-Demo',
    note:'Day 3 观察示例记录'
  })

  return {created:true}
}

module.exports={loadDemo}
