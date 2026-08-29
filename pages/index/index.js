const storage = require('../../utils/storage')
const fmt = require('../../utils/format')
const demo = require('../../utils/demo')

// Mini-program release policy: AI entry points are disabled.
// AI capabilities are reserved for future Web/App clients.
const scoreText={good:'良好',watch:'观察',bad:'异常'}
Page({
  data:{todayLabel:'',stats:{cells:0,today:0,due:0,alerts:0},cells:[],focusList:[],hasDemo:false},
  onShow(){this.load()},
  load(){
    const cells=storage.getCells().filter(c=>!c.archived)
    const records=storage.getAllRecords()
    const today=fmt.formatDate()
    const view=cells.map(c=>{
      const ds=fmt.dateStatus(c.nextActionDate)
      return Object.assign({},c,{
        displayName:c.alias||c.name,
        scoreText:scoreText[c.lastScore]||'未记录',
        lastText:c.lastRecordAt?fmt.formatDateTime(c.lastRecordAt):'还没有观察记录',
        dueText:c.nextActionType?`${c.nextActionType} · ${ds.text}`:ds.text,
        due:ds.due,
        overdue:ds.overdue
      })
    }).sort((a,b)=>Number(b.overdue)-Number(a.overdue)||Number(b.due)-Number(a.due)||Number(b.lastScore==='bad')-Number(a.lastScore==='bad')||(b.lastRecordAt||0)-(a.lastRecordAt||0))

    const focusList=view.filter(c=>c.due||c.lastScore==='watch'||c.lastScore==='bad').map(c=>{
      const reasons=[]
      if(c.due) reasons.push(c.dueText)
      if(c.lastScore==='bad') reasons.push('最近状态：异常')
      else if(c.lastScore==='watch') reasons.push('最近状态：观察')
      return Object.assign({},c,{focusText:reasons.join('；'),focusTone:(c.overdue||c.lastScore==='bad')?'danger':'warn'})
    })

    const stats={cells:view.length,today:records.filter(r=>fmt.formatDate(r.createdAt)===today).length,due:view.filter(c=>c.due).length,alerts:view.filter(c=>c.lastScore==='bad'||c.lastScore==='watch').length}
    this.setData({todayLabel:fmt.todayLabel(),stats,cells:view,focusList,hasDemo:view.some(c=>c.isDemo)})
  },
  createCell(){wx.navigateTo({url:'/pages/cell-add/cell-add'})},
  loadDemo(){
    const result=demo.loadDemo()
    wx.showToast({title:result.created?'体验数据已加载':'已有体验数据',icon:'success'})
    this.load()
  },
  openCell(e){wx.navigateTo({url:`/pages/cell/cell?id=${e.currentTarget.dataset.id}`})},
  quickRecord(e){wx.navigateTo({url:`/pages/add/add?cellId=${e.currentTarget.dataset.id}`})},
  goSearch(){wx.navigateTo({url:'/pages/search/search'})},
  goStats(){wx.navigateTo({url:'/pages/stats/stats'})},
  goFailureDiary(){wx.navigateTo({url:'/pages/failure-diary/failure-diary'})},
  goSettings(){wx.switchTab({url:'/pages/me/me'})},
  goLabs(){wx.switchTab({url:'/pages/labs/labs'})}
})
