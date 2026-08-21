const storage=require('../../utils/storage')
const fmt=require('../../utils/format')
const scoreText={good:'良好',watch:'观察',bad:'异常'}
Page({
  data:{id:'',record:null,cell:null},
  onLoad(options){this.setData({id:options.id||''});this.load()},
  load(){
    const r=storage.getRecord(this.data.id)
    if(!r){wx.showToast({title:'记录不存在',icon:'none'});return}
    const cell=storage.getCell(r.cellId)
    this.setData({record:Object.assign({},r,{tags:Array.isArray(r.tags)?r.tags:[],isKey:!!r.isKey,createdAtText:fmt.formatDateTime(r.createdAt),scoreText:scoreText[r.score]||'未评级'}),cell})
  },
  previewImage(e){wx.previewImage({current:e.currentTarget.dataset.src,urls:this.data.record.images||[]})},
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
