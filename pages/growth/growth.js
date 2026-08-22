const storage=require('../../utils/storage')
const fmt=require('../../utils/format')

Page({
 data:{points:[],summary:''},
 onShow(){this.load()},
 load(){
  const records=storage.getAllRecords().sort((a,b)=>a.createdAt-b.createdAt)
  const points=records.filter(r=>Number.isFinite(Number(r.confluence))).map(r=>({date:fmt.formatDate(r.createdAt),value:Number(r.confluence)}))
  let summary='暂无足够数据生成成长趋势'
  if(points.length){
   const avg=Math.round(points.reduce((s,p)=>s+p.value,0)/points.length)
   const max=Math.max(...points.map(p=>p.value))
   summary=`已有${points.length}个观察节点，平均汇合度${avg}%，最高${max}%。持续记录可建立你的个人细胞基准。`
  }
  this.setData({points,summary})
 }
})
