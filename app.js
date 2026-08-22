App({
  globalData: {
    appName: '细胞日记本',
    version: '0.2.0'
  },
  onLaunch() {
    const storage = require('./utils/storage')
    storage.ensureData()
    this.globalData.hasWelcomed = !!wx.getStorageSync('cellDiaryWelcomed')
  }
})
