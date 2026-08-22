Page({
  data:{type:'功能建议',content:''},
  types:['Bug反馈','功能建议','实验需求','其他想法'],
  chooseType(e){this.setData({type:e.currentTarget.dataset.type})},
  input(e){this.setData({content:e.detail.value})},
  submit(){
    const list=wx.getStorageSync('cell_diary_feedback')||[]
    list.unshift({type:this.data.type,content:this.data.content,createdAt:Date.now()})
    wx.setStorageSync('cell_diary_feedback',list)
    wx.showToast({title:'已记录反馈',icon:'success'})
    this.setData({content:''})
  }
})
