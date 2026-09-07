const storage = require('./storage')

function loadDemo(){
  const exists = storage.getCells().some(c => c.isDemo)
  if(exists) return {created:false}

  const cell = storage.createCell({
    name:'示例细胞（虚构）',
    alias:'体验培养时间线',
    passage:'18',
    vessel:'6孔板',
    condition:'示例条件',
    medium:'示例培养基',
    experimentGroup:'虚构体验组',
    startedAt:'2026-08-01',
    nextActionType:'实验总结',
    nextActionDate:'2026-08-08',
    note:'这是纯虚构体验数据，不代表开发者或任何用户的实验，不用于科研分析。'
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
      condition:'示例处理',
      confluence:75,
      morphology:'细胞密度增加，观察处理后状态变化',
      operation:'示例处理',
      score:'watch',
      note:'Day 3 处理观察示例记录'
    },
    {
      passage:'18',
      condition:'示例处理',
      confluence:82,
      morphology:'完成实验观察节点，建议结合对照分析',
      operation:'荧光观察',
      score:'watch',
      note:'Day 5 实验观察示例记录'
    }
  ]

  records.forEach(item=>storage.addObservation(cell.id,Object.assign({},item,{
    experimentGroup:'虚构体验组'
  })))

  return {created:true}
}

module.exports={loadDemo}
