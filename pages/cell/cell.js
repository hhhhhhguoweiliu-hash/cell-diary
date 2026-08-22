const storage=require('../../utils/storage')
const fmt=require('../../utils/format')
const cultureAssistant=require('../../utils/culture-assistant')
const experimentSummary=require('../../utils/experiment-summary')
const scoreText={good:'良好',watch:'观察',bad:'异常'}
Page({
  data:{id:'',cell:null,records:[],trend:[],due:null,assistant:null,photos:[],tagSummary:[],keyCount:0,favoriteCount:0,summary:null},
  onLoad(options){this.setData({id:options.id||''})},
  onShow(){this.load()},
  load(){
    const cell=storage.getCell(this.data.id)
    if(!cell){wx.showToast({title:'细胞档案不存在',icon:'none'});return}
    const sourceRecords=storage.getRecords(cell.id).sort((a,b)=>b.createdAt-a.createdAt)
    const records=sourceRecords.map((r,i)=>Object.assign({},r,{tags:Array.isArray(r.tags)?r.tags:[],isKey:!!r.isKey,dateText:fmt.formatDateTime(r.createdAt),dayText:cell.startedAt?`Day ${Math.max(1,fmt.daysBetween(cell.startedAt,r.createdAt)+1)}`:`记录 ${sourceRecords.length-i}`,scoreText:scoreText[r.score]||'未评级'}))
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
    const assistant=cultureAssistant.analyze(viewCell,sourceRecords,due)
    const summary=experimentSummary.buildSummary(viewCell,sourceRecords)
    this.setData({cell:viewCell,records,trend,due,assistant,photos:photos.slice(0,12),tagSummary,keyCount,favoriteCount,summary})
    wx.setNavigationBarTitle({title:cell.alias||cell.name})
  },
  addRecord(){wx.navigateTo({url:`/pages/add/add?cellId=${this.data.id}`})},
  openRecord(e){wx.navigateTo({url:`/pages/detail/detail?id=${e.currentTarget.dataset.id}`})},
  previewPhotos(e){const urls=this.data.photos.map(x=>x.src);if(urls.length)wx.previewImage({current:e.currentTarget.dataset.src,urls})},
  compare(){wx.navigateTo({url:`/pages/compare/compare?cellId=${this.data.id}`})},
  growth(){wx.navigateTo({url:`/pages/growth/growth?cellId=${this.data.id}`})},
  shareCard(){wx.navigateTo({url:`/pages/share/share?cellId=${this.data.id}`})},
  archive(){
    wx.showModal({title:'结束这批培养？',content:'归档后不会出现在首页，但历史记录会保留。',confirmText:'归档',success:r=>{if(r.confirm){storage.archiveCell(this.data.id,true);wx.navigateBack()}}})
  }
})
