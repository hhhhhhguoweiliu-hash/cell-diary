Page({
  openWechatPrivacy(){
    if(typeof wx.openPrivacyContract==='function')wx.openPrivacyContract({fail:()=>wx.showToast({title:'请在微信中查看隐私保护指引',icon:'none'})})
    else wx.showToast({title:'当前微信版本暂不支持直接打开',icon:'none'})
  }
})
