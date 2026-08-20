const storage=require('../../utils/storage')
const fmt=require('../../utils/format')
Page({
  data:{stats:{cells:0,records:0,good:0,alerts:0},cells:[],recent:[]},
  onShow(){
    const cells=storage.getCells().filter(c=>!c.archived)
    const records=storage.getAllRecords().sort((a,b)=>b.createdAt-a.createdAt)
    const views=cells.map(c=>{
      const rs=records.filter(r=>r.cellId===c.id)
      const first=rs[rs.length-1], last=rs[0]
      return {id:c.id,name:c.alias||c.name,cellName:c.name,count:rs.length,lastConfluence:last?last.confluence:'-',delta:first&&last?Number(last.confluence)-Number(first.confluence):0,lastDate:last?fmt.formatDate(last.createdAt):'未记录'}
    }).sort((a,b)=>b.count-a.count)
    this.setData({
      stats:{cells:cells.length,records:records.length,good:records.filter(r=>r.score==='good'&&!r.contamination&&!r.detachment).length,alerts:records.filter(r=>r.score!=='good'||r.contamination||r.detachment).length},
      cells:views,
      recent:records.slice(0,10).map(r=>Object.assign({},r,{dateText:fmt.formatDate(r.createdAt)}))
    })
  },
  openCell(e){wx.navigateTo({url:`/pages/cell/cell?id=${e.currentTarget.dataset.id}`})}
})
