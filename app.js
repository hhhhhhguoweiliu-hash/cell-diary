App({
  globalData:{
    appName:'显微日记',
    version:'1.2.2-beta',
    cloudAvailable:false,
    cloudEnvId:'cloud1-d7gshvnkrf026e713'
  },
  onLaunch(){
    const storage=require('./utils/storage')
    storage.ensureData()
    this.globalData.hasWelcomed=!!wx.getStorageSync('cellDiaryWelcomed')

    if(wx.cloud){
      try{
        wx.cloud.init({env:this.globalData.cloudEnvId,traceUser:false})
        this.globalData.cloudAvailable=true
      }catch(err){
        this.globalData.cloudAvailable=false
        console.warn('CloudBase init skipped:',err&&err.message?err.message:err)
      }
    }
  }
})
