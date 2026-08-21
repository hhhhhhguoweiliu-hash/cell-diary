const storage=require('../../utils/storage')
const fmt=require('../../utils/format')
const scoreText={good:'良好',watch:'观察',bad:'异常'}
Page({
  data:{id:'',record:null,cell:null,imageItems:[]},
  onLoad(options){this.setData({id:options.id||''});this.load()},
  load(){
    const r=storage.getRecord(this.data.id)
    if(!r){wx.showToast({title:'记录不存在',icon:'none'});return}
    const cell=storage.getCell(r.cellId)
    const imageItems=storage.normalizeImageMeta(r).map((item,index)=>Object.assign({},item,{index}))
    this.setData({record:Object.assign({},r,{tags:Array.isArray(r.tags)?r.tags:[],isKey:!!r.isKey,createdAtText:fmt.formatDateTime(r.createdAt),scoreText:scoreText[r.score]||'未评级'}),cell,imageItems})
  },
  previewImage(e){wx.previewImage({current:e.currentTarget.dataset.src,urls:this.data.imageItems.map(x=>x.src)})},
  toggleFavorite(e){
    const index=Number(e.currentTarget.dataset.index)
    const item=this.data.imageItems[index]
    if(!item)return
    storage.updateImageMeta(this.data.id,index,{favorite:!item.favorite})
    this.load()
    wx.showToast({title:item.favorite?'已取消收藏':'已收藏图片',icon:'none'})
  },
  editImageNote(e){
    const index=Number(e.currentTarget.dataset.index)
    const item=this.data.imageItems[index]
    if(!item)return
    wx.showModal({
      title:'图片备注',
      editable:true,
      content:item.note||'',
      placeholderText:'例如：缺氧 24 h 后、边缘脱落明显',
      confirmText:'保存',
      success:res=>{
        if(!res.confirm)return
        storage.updateImageMeta(this.data.id,index,{note:res.content||''})
        this.load()
        wx.showToast({title:'图片备注已保存',icon:'none'})
      }
    })
  },
  toggleKey(){
    if(!this.data.record)return
    const next=!this.data.record.isKey
    storage.updateRecord(this.data.id,{isKey:next})
    this.load()
    wx.showToast({title:next?'已标为关键记录':'已取消关键标记',icon:'none'})
  },
  goCell(){if(this.data.cell)wx.redirectTo({url:`/pages/cell/cell?id=${this.data.cell.id}`})},
  remove(){
    wx.showModal({title:'删除这条记录？',content:'只删除本次观察，不会删除整个细胞档案。',confirmColor:'#B44A52',success:res=>{
      if(!res.confirm)return
      ;(this.data.record.images||[]).forEach(path=>{if(path.indexOf('wxfile://')===0)wx.removeSavedFile({filePath:path})})
      const cellId=this.data.record.cellId;storage.removeRecord(this.data.id)
      wx.redirectTo({url:`/pages/cell/cell?id=${cellId}`})
    }})
  }
})
