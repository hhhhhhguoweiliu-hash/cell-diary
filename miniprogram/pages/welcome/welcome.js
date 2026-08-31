const demo = require('../../utils/demo')
Page({
  loadDemo(){
    const result = demo.loadDemo()
    wx.setStorageSync('cellDiaryWelcomed', true)
    wx.showToast({title: result.created ? '体验数据已加载' : '已有体验数据', icon:'success'})
    setTimeout(()=>wx.switchTab({url:'/pages/index/index'}),600)
  },
  start(){
    wx.setStorageSync('cellDiaryWelcomed', true)
    wx.switchTab({url:'/pages/index/index'})
  }
})
