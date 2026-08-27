const feedbackStore=require('../../utils/feedback')

Page({
  data:{type:'功能建议',content:''},
  types:['Bug反馈','功能建议','实验需求','其他想法'],
  chooseType(e){this.setData({type:e.currentTarget.dataset.type})},
  input(e){this.setData({content:e.detail.value})},
  submit(){
    const content=String(this.data.content||'').trim()
    if(!content)return wx.showToast({title:'先写一点反馈内容',icon:'none'})
    feedbackStore.add({type:this.data.type,content})
    wx.showToast({title:'草稿已保存在本机',icon:'none'})
    this.setData({content:''})
  }
})
