function bytesLabel(value){
  const bytes=Math.max(0,Number(value||0))
  if(bytes>=1024*1024*1024)return `${(bytes/(1024*1024*1024)).toFixed(1)} GB`
  if(bytes>=1024*1024)return `${(bytes/(1024*1024)).toFixed(1)} MB`
  if(bytes>=1024)return `${(bytes/1024).toFixed(0)} KB`
  return `${bytes} B`
}
function dateLabel(value){
  const ts=Number(value||0);if(!ts)return '长期有效'
  const d=new Date(ts),pad=n=>String(n).padStart(2,'0')
  return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`
}
function spaceStateLabel(usage){
  if(usage.spaceState==='active')return usage.planExpiresAt?`有效至 ${dateLabel(usage.planExpiresAt)}`:'有效'
  if(usage.spaceState==='grace')return `已到期 · 宽限至 ${dateLabel(usage.spaceGraceUntil)}`
  if(usage.spaceState==='expired')return '已过宽限期 · 仅保留现有数据，暂不可新增上传'
  return '未开通图片空间'
}

Page({
  data:{loading:false,paying:false,usage:null,aiCredits:'—',aiBonus:'—',aiPaid:'—',spaceUsed:'—',spaceQuota:'—',spaceRemaining:'—',spaceStateText:'—',paymentSupported:false,paymentConfigured:false,products:[]},
  onLoad(){this.refresh()},
  onPullDownRefresh(){this.refresh().finally(()=>wx.stopPullDownRefresh())},
  async refresh(){
    this.setData({loading:true,paymentSupported:typeof wx.requestVirtualPayment==='function'||wx.canIUse('requestVirtualPayment')})
    try{
      const res=await wx.cloud.callFunction({name:'aiAccount',data:{action:'status'}})
      const result=res&&res.result&&res.result.success?res.result.result:null
      if(!result)throw new Error((res&&res.result&&res.result.error)||'AI_ACCOUNT_STATUS_FAILED')
      const usage=result.usage||{}
      this.setData({usage,aiCredits:String(usage.aiCreditsBalance==null?'—':usage.aiCreditsBalance),aiBonus:String(usage.aiCreditsBonusBalance==null?'—':usage.aiCreditsBonusBalance),aiPaid:String(usage.aiCreditsPaidBalance==null?'—':usage.aiCreditsPaidBalance),spaceUsed:bytesLabel(usage.usedBytes),spaceQuota:usage.quotaBytes?bytesLabel(usage.quotaBytes):'未开通',spaceRemaining:bytesLabel(usage.remainingBytes),spaceStateText:spaceStateLabel(usage),paymentConfigured:!!result.virtualPaymentConfigured,products:Array.isArray(result.products)?result.products:[]})
    }catch(error){
      wx.showModal({title:'额度读取失败',content:String(error&&error.message||error),showCancel:false})
    }finally{this.setData({loading:false})}
  },
  async buy(event){
    if(this.data.paying)return
    if(!this.data.paymentSupported){wx.showModal({title:'当前环境不支持',content:'当前微信/系统环境暂不能发起小程序虚拟支付。你仍可继续使用已有额度。',showCancel:false});return}
    if(!this.data.paymentConfigured){wx.showModal({title:'支付尚未配置',content:'额度中心已经接好虚拟支付入口，但当前账号还没有配置正式商品和下单签名服务。不会产生虚假订单或扣款。',showCancel:false});return}
    const productId=event.currentTarget.dataset.product
    if(!productId)return
    this.setData({paying:true})
    try{
      const res=await wx.cloud.callFunction({name:'aiAccount',data:{action:'createOrder',productId}})
      const order=res&&res.result&&res.result.success?res.result.result:null
      if(!order)throw new Error((res&&res.result&&res.result.error)||'PAYMENT_ORDER_FAILED')
      await new Promise((resolve,reject)=>wx.requestVirtualPayment({orderid:order.orderid,mode:order.mode,paySig:order.paySig,signData:order.signData,signature:order.signature,success:resolve,fail:reject}))
      wx.showToast({title:'支付已提交',icon:'success'})
      setTimeout(()=>this.refresh(),1800)
    }catch(error){
      const text=String(error&&error.errMsg||error&&error.message||error)
      if(!/cancel/i.test(text))wx.showModal({title:'支付未完成',content:text,showCancel:false})
    }finally{this.setData({paying:false})}
  }
})
