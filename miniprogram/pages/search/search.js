const storage=require('../../utils/storage')
const fmt=require('../../utils/format')
const recordOperations=require('../../utils/record-operations')
const scoreText={good:'良好',watch:'观察',bad:'异常'}

function normalize(value){return String(value==null?'':value).toLowerCase()}
function termsOf(query){return normalize(query).trim().split(/\s+/).filter(Boolean)}
function matches(parts,terms){
  if(!terms.length)return true
  const hay=parts.map(x=>Array.isArray(x)?x.join(' '):x).map(normalize).join(' ')
  return terms.every(term=>hay.indexOf(term)>=0)
}

Page({
  data:{query:'',mode:'all',stats:{cells:0,records:0,photos:0,favorites:0},cells:[],records:[],photos:[],hasSource:false},
  onShow(){this.loadSource()},
  loadSource(){
    this._cells=storage.getCells().slice().sort((a,b)=>(b.lastRecordAt||b.updatedAt||0)-(a.lastRecordAt||a.updatedAt||0))
    this._records=storage.getAllRecords().slice().sort((a,b)=>b.createdAt-a.createdAt)
    this.apply()
  },
  onQuery(e){this.setData({query:e.detail.value});this.apply(e.detail.value,this.data.mode)},
  setMode(e){const mode=e.currentTarget.dataset.mode||'all';this.setData({mode});this.apply(this.data.query,mode)},
  clearSearch(){this.setData({query:'',mode:'all'});this.apply('','all')},
  apply(query=this.data.query,mode=this.data.mode){
    const cells=this._cells||[],records=this._records||[]
    const terms=termsOf(query)
    const cellMap={};cells.forEach(c=>cellMap[c.id]=c)
    const recordViews=records.map(r=>{
      const c=cellMap[r.cellId]||{}
      const imageMeta=storage.normalizeImageMeta(r)
      const imageNotes=imageMeta.map(x=>x.note).filter(Boolean)
      const operationText=recordOperations.operationText(r),platingText=recordOperations.platingText(r)
      return Object.assign({},r,{
        cellDisplay:c.alias||c.name||r.cellName||'未命名细胞',
        archived:!!c.archived,
        tags:Array.isArray(r.tags)?r.tags:[],
        isKey:!!r.isKey,
        imageMeta,
        favoriteCount:imageMeta.filter(x=>x.favorite).length,
        dateText:fmt.formatDateTime(r.createdAt),
        scoreText:scoreText[r.score]||'未评级',
        operationText,platingText,
        searchParts:[c.name,c.alias,c.experimentGroup,c.condition,c.medium,c.note,r.cellName,r.experimentGroup,r.tags,operationText,platingText,r.morphology,r.medium,r.condition,r.note,imageNotes]
      })
    })
    const modePass=r=>mode==='key'?r.isKey:mode==='favorite'?r.favoriteCount>0:mode==='image'?(r.images||[]).length>0:true
    const matchedRecords=recordViews.filter(r=>modePass(r)&&matches(r.searchParts,terms))
    const matchedCellIds=new Set(matchedRecords.map(r=>r.cellId))
    const matchedCells=cells.filter(c=>{
      const direct=matches([c.name,c.alias,c.experimentGroup,c.condition,c.medium,c.note],terms)
      if(mode==='all')return direct||matchedCellIds.has(c.id)
      return matchedCellIds.has(c.id)
    }).map(c=>Object.assign({},c,{displayName:c.alias||c.name,lastText:c.lastRecordAt?fmt.formatDateTime(c.lastRecordAt):'未记录'}))
    const photos=[]
    matchedRecords.forEach(r=>r.imageMeta.forEach((meta,index)=>{
      if(mode==='favorite'&&!meta.favorite)return
      photos.push({id:`${r.id}_${index}`,recordId:r.id,index,src:meta.src,note:meta.note,favorite:meta.favorite,isKey:r.isKey,cellDisplay:r.cellDisplay,experimentGroup:r.experimentGroup||'',dateText:fmt.shortDate(r.createdAt)})
    }))
    photos.sort((a,b)=>Number(b.favorite)-Number(a.favorite)||Number(b.isKey)-Number(a.isKey))
    const favoriteTotal=recordViews.reduce((sum,r)=>sum+r.favoriteCount,0)
    const hasSource=cells.length>0||records.length>0
    this.setData({
      stats:{cells:matchedCells.length,records:matchedRecords.length,photos:photos.length,favorites:favoriteTotal},
      cells:matchedCells.slice(0,20),
      records:matchedRecords.slice(0,30),
      photos:photos.slice(0,24),
      hasSource
    })
  },
  openCell(e){wx.navigateTo({url:`/pages/cell/cell?id=${e.currentTarget.dataset.id}`})},
  openRecord(e){wx.navigateTo({url:`/pages/detail/detail?id=${e.currentTarget.dataset.id}`})},
  previewPhoto(e){const urls=this.data.photos.map(x=>x.src);if(urls.length)wx.previewImage({showmenu:false,current:e.currentTarget.dataset.src,urls})},
  toggleFavorite(e){
    const recordId=e.currentTarget.dataset.record
    const index=Number(e.currentTarget.dataset.index)
    const record=storage.getRecord(recordId);if(!record)return
    const item=storage.normalizeImageMeta(record)[index];if(!item)return
    storage.updateImageMeta(recordId,index,{favorite:!item.favorite})
    this.loadSource()
    wx.showToast({title:item.favorite?'已取消收藏':'已收藏图片',icon:'none'})
  },
  editPhotoNote(e){
    const recordId=e.currentTarget.dataset.record
    const index=Number(e.currentTarget.dataset.index)
    const record=storage.getRecord(recordId);if(!record)return
    const item=storage.normalizeImageMeta(record)[index];if(!item)return
    wx.showModal({title:'图片备注',editable:true,content:item.note||'',placeholderText:'写下这张图值得记住的点',confirmText:'保存',success:res=>{
      if(!res.confirm)return
      storage.updateImageMeta(recordId,index,{note:res.content||''})
      this.loadSource();wx.showToast({title:'备注已保存',icon:'none'})
    }})
  }
})
