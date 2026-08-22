const ai=require('../../utils/ai')

Page({
  data:{input:'',result:''},
  onInput(e){this.setData({input:e.detail.value})},
  generate(){
    const text=String(this.data.input||'').trim()
    if(!text){
      wx.showToast({title:'先写下实验信息',icon:'none'})
      return
    }
    this.setData({result:ai.generateRecord(text)})
  }
})
