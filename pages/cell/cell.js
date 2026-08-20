const storage=require('../../utils/storage')
const fmt=require('../../utils/format')
const scoreText={good:'良好',watch:'观察',bad:'异常'}
Page({
  data:{id:'',cell:null,records:[],trend:[],due:null},
  onLoad(options){this.setData({id:options.id||''})},
  onShow(){this.load()},
  load(){
    const cell=storage.getCell(this.data.id)
    if(!cell){wx.showToast({title:'细胞档案不存在',icon:'none'});return}
    const records=storage.getRecords(cell.id).sort((a,b)=>b.createdAt-a.createdAt).map((r,i)=>Object.assign({},r,{dateText:fmt.formatDateTime(r.createdAt),dayText:cell.startedAt?`Day ${Math.max(1,fmt.daysBetween(cell.startedAt,r.createdAt)+1)}`:`记录 ${storage.getRecords(cell.id).length-i}`,scoreText:scoreText[r.score]||'未评级'}))
    const due=fmt.dateStatus(cell.nextActionDate)
    const trend=records.slice(0,6).reverse().map(r=>({id:r.id,date:fmt.shortDate(r.createdAt),value:Number(r.confluence||0),height:Math.max(10,Number(r.confluence||0))}))
    this.setData({cell:Object.assign({},cell,{displayName:cell.alias||cell.name,ageDays:cell.startedAt?fmt.daysBetween(cell.startedAt)+1:'-',dueText:cell.nextActionType?`${cell.nextActionType} · ${due.text}`:due.text}),records,trend,due})
    wx.setNavigationBarTitle({title:cell.alias||cell.name})
  },
  addRecord(){wx.navigateTo({url:`/pages/add/add?cellId=${this.data.id}`})},
  openRecord(e){wx.navigateTo({url:`/pages/detail/detail?id=${e.currentTarget.dataset.id}`})},
  compare(){wx.navigateTo({url:`/pages/compare/compare?cellId=${this.data.id}`})},
  shareCard(){wx.navigateTo({url:`/pages/share/share?cellId=${this.data.id}`})},
  archive(){
    wx.showModal({title:'结束这批培养？',content:'归档后不会出现在首页，但历史记录会保留。',confirmText:'归档',success:r=>{if(r.confirm){storage.archiveCell(this.data.id,true);wx.navigateBack()}}})
  }
})
