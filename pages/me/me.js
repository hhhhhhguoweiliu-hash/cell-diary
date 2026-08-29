const accountStore=require('../../utils/account-profile')
const cloudSync=require('../../utils/cloud-sync')

function normalize(profile){
  if(!profile||!profile.linked)return null
  return Object.assign({},profile,{userIdShort:profile.userId?String(profile.userId).slice(-8):''})
}

Page({
  data:{profile:null,linked:false},
  onShow(){this.load()},
  load(){
    const cached=accountStore.isLinked()?normalize(accountStore.getCachedProfile()):null
    this.setData({profile:cached,linked:!!cached})
    if(cached)this.refreshProfile()
  },
  async refreshProfile(){
    try{
      const profile=normalize(await accountStore.getProfile())
      this.setData({profile,linked:!!profile})
    }catch(err){}
  },
  editProfile(){wx.navigateTo({url:'/pages/settings/settings?account=1'})},
  openSettings(){wx.navigateTo({url:'/pages/settings/settings'})},
  openFailureDiary(){wx.navigateTo({url:'/pages/failure-diary/failure-diary'})},
  openPrivacy(){
    if(typeof wx.openPrivacyContract==='function')wx.openPrivacyContract({fail:()=>wx.showToast({title:'请在小程序后台配置隐私指引',icon:'none'})})
    else wx.showToast({title:'请在微信中查看隐私保护指引',icon:'none'})
  },
  openLabs(){wx.switchTab({url:'/pages/labs/labs'})},
  openDiary(){wx.switchTab({url:'/pages/index/index'})},
  cloudStatus(){return cloudSync.hasConsent()?'已启用':'未启用'}
})
