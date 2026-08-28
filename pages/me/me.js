const accountStore=require('../../utils/account-profile')
const cloudSync=require('../../utils/cloud-sync')

function normalize(profile){
  if(!profile||!profile.linked)return null
  return Object.assign({},profile,{userIdShort:profile.userId?String(profile.userId).slice(-8):''})
}
function friendly(err){
  const text=String(err&&(err.errMsg||err.message||err.code)||'ACCOUNT_LOGIN_FAILED')
  if(text.includes('no permission')||text.includes('jsapi has no permission'))return '当前小程序主体或认证状态暂没有“手机号快速验证”权限。微信该能力通常要求非个人且完成认证的小程序。你仍可以继续本地使用；完成主体认证后即可使用这里的一键手机号登录。'
  if(text.includes('PRIVACY'))return '微信隐私授权尚未完成。请先在小程序后台配置并发布《用户隐私保护指引》，然后重试。'
  if(text.includes('PHONE_AUTH_CANCELLED')||text.includes('getPhoneNumber:fail user deny'))return '你取消了手机号授权，没有建立手机号绑定。'
  if(text.includes('PHONE_AUTH_FAILED:'))return `手机号授权失败：${text.split('PHONE_AUTH_FAILED:')[1]||'请稍后重试'}`
  if(text.includes('ACCOUNT_CLOUD_UNAVAILABLE'))return '当前云开发连接不可用，请检查网络和 accountProfile 云函数部署。'
  return text
}

Page({
  data:{profile:null,linked:false,phoneLinked:false,agreement:false,busy:false},
  onShow(){this.load()},
  load(){
    const cached=accountStore.isLinked()?normalize(accountStore.getCachedProfile()):null
    this.setData({profile:cached,linked:!!cached,phoneLinked:!!(cached&&cached.phoneLinked)})
    if(cached)this.refreshProfile()
  },
  async refreshProfile(){
    try{
      const profile=normalize(await accountStore.getProfile())
      this.setData({profile,linked:!!profile,phoneLinked:!!(profile&&profile.phoneLinked)})
    }catch(err){}
  },
  toggleAgreement(){this.setData({agreement:!this.data.agreement})},
  async onGetPhoneNumber(e){
    if(!this.data.agreement){wx.showToast({title:'请先阅读并同意隐私说明',icon:'none'});return}
    const detail=e&&e.detail||{}
    if(!detail.code){wx.showModal({title:'未完成授权',content:friendly({errMsg:detail.errMsg||'PHONE_AUTH_CANCELLED'}),showCancel:false});return}
    if(this.data.busy)return
    this.setData({busy:true});wx.showLoading({title:'正在登录',mask:true})
    try{
      const profile=normalize(await accountStore.bindPhone(detail.code))
      this.setData({profile,linked:!!profile,phoneLinked:!!(profile&&profile.phoneLinked)})
      wx.showToast({title:'微信账号已登录',icon:'success'})
    }catch(err){wx.showModal({title:'登录失败',content:friendly(err),showCancel:false})}
    finally{wx.hideLoading();this.setData({busy:false})}
  },
  editProfile(){wx.navigateTo({url:'/pages/settings/settings?account=1'})},
  openSettings(){wx.navigateTo({url:'/pages/settings/settings'})},
  openPrivacy(){
    if(typeof wx.openPrivacyContract==='function')wx.openPrivacyContract({fail:()=>wx.showToast({title:'请在小程序后台配置隐私指引',icon:'none'})})
    else wx.showToast({title:'请在微信中查看隐私保护指引',icon:'none'})
  },
  openLabs(){wx.switchTab({url:'/pages/labs/labs'})},
  openDiary(){wx.switchTab({url:'/pages/index/index'})},
  cloudStatus(){return cloudSync.hasConsent()?'已启用':'未启用'}
})
