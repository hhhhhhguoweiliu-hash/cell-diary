const demo = require('../../utils/demo')
const appShare = require('../../utils/app-share')
Page({
  onShow(){appShare.showAppShareMenu(true)},
  onShareAppMessage: appShare.shareApp,
  onShareTimeline: appShare.shareWelcomeTimeline,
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
