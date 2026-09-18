const storage=require('../../utils/storage')
const fmt=require('../../utils/format')
const experimentSummary=require('../../utils/experiment-summary')
const recordOperations=require('../../utils/record-operations')
const reminders=require('../../utils/reminders')
const recap=require('../../utils/record-recap')

// Mini-program release policy: AI/assistant features are disabled here.
const scoreText={good:'良好',watch:'观察',bad:'异常'}
Page({
  data:{id:'',cell:null,records:[],trend:[],due:null,photos:[],tagSummary:[],keyCount:0,favoriteCount:0,summary:null,lifecycle:null},
  onLoad(options){this.setData({id:options.id||''})},
  onShow(){this.load()},
  load(){
    const cell=storage.getCell(this.data.id)
    if(!cell){wx.showToast({title:'细胞档案不存在',icon:'none'});return}
    const sourceRecords=storage.getRecords(cell.id).sort((a,b)=>b.createdAt-a.createdAt)
    const chronological=sourceRecords.slice().sort((a,b)=>a.createdAt-b.createdAt)
    const records=sourceRecords.map((r,i)=>Object.assign({},r,{tags:Array.isArray(r.tags)?r.tags:[],isKey:!!r.isKey,dateText:fmt.formatDateTime(r.createdAt),dayText:cell.startedAt?`Day ${Math.max(1,fmt.daysBetween(cell.startedAt,r.createdAt)+1)}`:`记录 ${sourceRecords.length-i}`,scoreText:scoreText[r.score]||'未评级',operationText:recordOperations.operationText(r),platingText:recordOperations.platingText(r)}))
    const due=fmt.dateStatus(cell.nextActionDate)
    const trend=records.slice(0,6).reverse().map(r=>({id:r.id,date:fmt.shortDate(r.createdAt),value:Number(r.confluence||0),height:Math.max(10,Number(r.confluence||0))}))
    const photos=[]
    sourceRecords.forEach(r=>storage.normalizeImageMeta(r).forEach((meta,index)=>photos.push({id:`${r.id}_${index}`,src:meta.src,dateText:fmt.shortDate(r.createdAt),recordId:r.id,index,isKey:!!r.isKey,favorite:meta.favorite,note:meta.note,tags:Array.isArray(r.tags)?r.tags:[]})))
    const counts={}
    sourceRecords.forEach(r=>(Array.isArray(r.tags)?r.tags:[]).forEach(tag=>{counts[tag]=(counts[tag]||0)+1}))
    const tagSummary=Object.keys(counts).map(label=>({label,count:counts[label]})).sort((a,b)=>b.count-a.count||a.label.localeCompare(b.label)).slice(0,6)
    const keyCount=sourceRecords.filter(r=>r.isKey).length
    const favoriteCount=photos.filter(p=>p.favorite).length
    const viewCell=Object.assign({},cell,{displayName:cell.alias||cell.name,ageDays:cell.startedAt?fmt.daysBetween(cell.startedAt)+1:'-',dueText:cell.nextActionType?`${cell.nextActionType} · ${due.text}`:due.text})
    const summary=experimentSummary.buildSummary(viewCell,sourceRecords)
    const firstRecord=chronological[0]||null
    const lifecycle={
      startedAtText:cell.startedAt||fmt.formatDate(cell.createdAt),
      firstRecordText:firstRecord?fmt.formatDate(firstRecord.createdAt):'还没有记录',
      recordCount:sourceRecords.length,
      photoCount:photos.length,
      passageCount:sourceRecords.filter(r=>recordOperations.hasOperation(r,'传代')).length,
      keyEventCount:sourceRecords.filter(r=>r.isKey||['传代','冻存','复苏','加药','转染'].some(op=>recordOperations.hasOperation(r,op))).length,
      currentPassage:cell.passage||'-'
    }
    this.setData({cell:viewCell,records,trend,due,photos:photos.slice(0,12),tagSummary,keyCount,favoriteCount,summary,lifecycle,recentOperations:recap.recentOperations(sourceRecords)})
    wx.setNavigationBarTitle({title:cell.alias||cell.name})
  },
  addRecord(){wx.navigateTo({url:`/pages/add/add?cellId=${this.data.id}`})},
  openRecap(){this.setData({recapOpen:!this.data.recapOpen,recapText:recap.buildRecap(this.data.cell,storage.getRecords(this.data.id))})},
  editRecap(e){this.setData({recapText:e.detail.value})},
  copyRecap(){wx.setClipboardData({data:this.data.recapText||'',success:()=>wx.showToast({title:'摘要已复制',icon:'success'})})},
  askWithContext(){wx.navigateTo({url:`/pages/share/share?cellId=${this.data.id}&mode=help`})},
  async manageReminder(){
    wx.showLoading({title:'查询提醒'})
    try{
      const result=await reminders.getByCell(this.data.id),r=result&&result.reminder
      wx.hideLoading()
      if(!r){wx.showModal({title:'没有待发送提醒',content:'在新增记录的“安排下一步”中开启“微信到点提醒”，即可设置一次主动提醒。',showCancel:false});return}
      wx.showModal({title:'当前微信提醒',content:`${r.actionType||'下一步'} · ${fmt.formatDateTime(r.scheduledAt)}

取消后不会影响本地的“下一步”记录。`,confirmText:'取消提醒',cancelText:'保留提醒',success:res=>{if(res.confirm)reminders.cancelByCell(this.data.id).then(()=>wx.showToast({title:'提醒已取消',icon:'success'})).catch(err=>wx.showToast({title:reminders.friendlyError(err),icon:'none'}))}})
    }catch(err){wx.hideLoading();wx.showToast({title:reminders.friendlyError(err),icon:'none'})}
  },
  openRecord(e){if(!e.currentTarget.dataset.id)return;wx.navigateTo({url:`/pages/detail/detail?id=${e.currentTarget.dataset.id}`})},
  previewPhotos(e){const urls=this.data.photos.map(x=>x.src);if(urls.length)wx.previewImage({current:e.currentTarget.dataset.src,urls})},
  compare(){wx.navigateTo({url:`/pages/compare/compare?cellId=${this.data.id}`})},
  growth(){wx.navigateTo({url:`/pages/growth/growth?cellId=${this.data.id}`})},
  shareCard(){wx.navigateTo({url:`/pages/share/share?cellId=${this.data.id}`})},
  archive(){
    wx.showModal({
      title:'结束这批培养？',content:'归档后不会出现在首页，但这批细胞从开始到结束的全部时间线都会保留。',confirmText:'归档',
      success:r=>{
        if(!r.confirm)return
        storage.archiveCell(this.data.id,true)
        if(!this.data.records.length){wx.navigateBack();return}
        wx.showModal({
          title:'这批细胞的一生记录完成了',
          content:`你一共留下了 ${this.data.records.length} 条培养记录。要不要把这一批从开始到结束整理成一篇成长日记？`,
          confirmText:'生成回顾',cancelText:'先归档',
          success:next=>{
            if(next.confirm)wx.redirectTo({url:`/pages/share/share?cellId=${this.data.id}&mode=growth`})
            else wx.navigateBack()
          },
          fail:()=>wx.navigateBack()
        })
      }
    })
  }
})
