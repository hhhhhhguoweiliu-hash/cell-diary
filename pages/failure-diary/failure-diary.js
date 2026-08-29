const helpHistory=require('../../utils/help-history')
const fmt=require('../../utils/format')

const outcomeText={
  recovered:'恢复正常',improved:'有所改善',unchanged:'没有明显变化',worse:'更严重了',
  contamination:'后续确认污染',other:'其他结果',unknown:'仍无法判断'
}

function normalize(item){
  return Object.assign({},item,{
    outcomeLabel:outcomeText[item.outcome]||'已补充结果',
    dateText:item.resolvedAt?fmt.formatDate(item.resolvedAt):''
  })
}

Page({
  data:{cases:[]},
  onShow(){this.load()},
  load(){
    const cases=helpHistory.list().filter(x=>x&&x.resolved&&x.category!=='cell_resource_lead').map(normalize)
    this.setData({cases})
  },
  openCase(e){
    const id=e.currentTarget.dataset.id||''
    const token=e.currentTarget.dataset.token||''
    if(!id)return
    wx.navigateTo({url:`/pages/failure-card/failure-card?id=${encodeURIComponent(id)}&token=${encodeURIComponent(token)}`})
  },
  openLabs(){wx.switchTab({url:'/pages/labs/labs'})}
})
