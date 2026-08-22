App({
  globalData:{
    appName:'细胞日记本',
    version:'1.1.0-beta',
    cloudAvailable:false
  },
  onLaunch(){
    const storage=require('./utils/storage')
    storage.ensureData()
    this.globalData.hasWelcomed=!!wx.getStorageSync('cellDiaryWelcomed')

    if(wx.cloud){
      try{
        // 未显式指定 env 时使用该小程序第一个云开发环境；尚未开通云开发时 AI 会自动降级到本地整理。
        wx.cloud.init({traceUser:false})
        this.globalData.cloudAvailable=true
      }catch(err){
        this.globalData.cloudAvailable=false
        console.warn('CloudBase init skipped:',err&&err.message?err.message:err)
      }
    }
  }
})
