require('./utils/help-share-guard').install()

App({
  globalData:{
    appName:'显微日记',
    version:require('./version.json').version,
    cloudInitialized:false,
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
        this.globalData.cloudInitialized=true
        this.globalData.cloudAvailable=wx.getStorageSync('cell_diary_cloud_consent_v1')===true
      }catch(err){
        this.globalData.cloudInitialized=false
        this.globalData.cloudAvailable=false
        console.warn('CloudBase init skipped:',err&&err.message?err.message:err)
      }
    }
  }
})