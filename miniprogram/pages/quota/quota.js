const {displayOrder}=require('../../utils/order-display')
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
function orderStateLabel(order){
  if(!order)return ''
  if(order.status==='fulfilled')return `${order.label||order.productId} · 已到账`
  if(order.status==='refund_pending_review')return `${order.label||order.productId} · 退款处理中`
  return `${order.label||order.productId} · 等待支付/到账确认`
}
function sleep(ms){return new Promise(resolve=>setTimeout(resolve,ms))}
function paymentFailureCopy(stage){
  if(stage==='create-order')return '支付服务暂时无法创建订单，请稍后重试。本次未产生扣款。'
  if(stage==='request-payment')return '支付未完成，请先确认微信支付结果。若已经扣款，请勿重复支付，可稍后下拉刷新查看到账状态。'
  return '支付结果暂未确认，请勿重复支付。请稍后下拉刷新额度。'
}

Page({
  data:{appVersion:require('../../version').version,loading:false,paying:false,usage:null,aiCredits:'—',aiBonus:'—',aiPaid:'—',spaceUsed:'—',spaceQuota:'—',spaceRemaining:'—',spaceStateText:'—',paymentSupported:false,paymentConfigured:false,paymentEnv:0,products:[],lastOrderText:'',orders:[],ordersLoading:false,ordersLoaded:false,ordersError:'',ordersCursor:'',expandedOrder:'',refreshingOrder:''},
  onLoad(){return this.refreshAll()},
  onPullDownRefresh(){this.refreshAll().finally(()=>wx.stopPullDownRefresh())},
  refreshAll(){return Promise.all([this.refresh(),this.loadOrders(true)])},
  reloadOrders(){return this.loadOrders(true)},
  loadMoreOrders(){return this.loadOrders(false)},
  async loadOrders(reset){
    if(!reset&&(this.data.ordersLoading||!this.data.ordersCursor))return
    const revision=reset?(this._ordersRevision||0)+1:(this._ordersRevision||0)
    this._ordersRevision=revision
    const cursor=reset?'':this.data.ordersCursor
    this.setData({ordersLoading:true,ordersError:''})
    try{
      const res=await wx.cloud.callFunction({name:'aiAccount',data:{action:'listOrders',cursor}})
      const result=res&&res.result&&res.result.success&&res.result.result
      if(!result||!Array.isArray(result.items)||typeof result.nextCursor!=='string')throw Error('ORDER_LIST_UNAVAILABLE')
      if(revision!==this._ordersRevision)return
      const items=result.items.map(displayOrder),combined=reset?items:this.data.orders.concat(items)
      const seen=new Set(),orders=combined.filter(item=>{if(!item.outTradeNo||seen.has(item.outTradeNo))return false;seen.add(item.outTradeNo);return true})
      this.setData({orders,ordersLoaded:true,ordersCursor:result.nextCursor,expandedOrder:reset?'':this.data.expandedOrder})
    }catch(_){if(revision===this._ordersRevision)this.setData({ordersError:'订单读取失败，请重试。已显示的记录可能不是最新状态。'})}
    finally{if(revision===this._ordersRevision)this.setData({ordersLoading:false})}
  },
  toggleOrder(event){const id=event.currentTarget.dataset.order;if(this.data.orders.some(order=>order.outTradeNo===id))this.setData({expandedOrder:this.data.expandedOrder===id?'':id})},
  copyOrder(event){const id=event.currentTarget.dataset.order;if(this.data.orders.some(order=>order.outTradeNo===id))wx.setClipboardData({data:id})},
  async refreshOrder(event){
    const id=event.currentTarget.dataset.order
    if(this.data.refreshingOrder||this.data.ordersLoading||!this.data.orders.some(order=>order.outTradeNo===id))return
    const revision=this._ordersRevision;this.setData({refreshingOrder:id})
    try{
      const res=await wx.cloud.callFunction({name:'aiAccount',data:{action:'orderStatus',outTradeNo:id}})
      const order=res&&res.result&&res.result.success&&res.result.result
      if(!order||order.outTradeNo!==id)throw Error('ORDER_STATUS_UNAVAILABLE')
      if(revision===this._ordersRevision)this.setData({orders:this.data.orders.map(item=>item.outTradeNo===id?displayOrder(order):item)})
      await this.refresh()
    }catch(_){wx.showToast({title:'状态未能更新，请稍后重试',icon:'none'})}
    finally{this.setData({refreshingOrder:''})}
  },
  async refresh(){
    this.setData({loading:true,paymentConfigured:false,products:[],paymentSupported:require('../../utils/virtual-pay-support').paymentSupported(wx)})
    try{
      const res=await wx.cloud.callFunction({name:'aiAccount',data:{action:'status'}})
      const result=res&&res.result&&res.result.success?res.result.result:null
      if(!result)throw new Error((res&&res.result&&res.result.error)||'AI_ACCOUNT_STATUS_FAILED')
      const usage=result.usage||{},recent=Array.isArray(result.recentOrders)?result.recentOrders:[]
      this.setData({usage,aiCredits:String(usage.aiCreditsBalance==null?'—':usage.aiCreditsBalance),aiBonus:String(usage.aiCreditsBonusBalance==null?'—':usage.aiCreditsBonusBalance),aiPaid:String(usage.aiCreditsPaidBalance==null?'—':usage.aiCreditsPaidBalance),spaceUsed:bytesLabel(usage.usedBytes),spaceQuota:usage.quotaBytes?bytesLabel(usage.quotaBytes):'未开通',spaceRemaining:bytesLabel(usage.remainingBytes),spaceStateText:spaceStateLabel(usage),paymentConfigured:!!result.virtualPaymentConfigured,paymentEnv:Number(result.paymentEnv||0),products:Array.isArray(result.products)?result.products:[],lastOrderText:orderStateLabel(recent[0])})
    }catch(error){
      wx.showModal({title:'额度读取失败',content:'暂时无法读取最新额度和商品，请检查网络后重试。',showCancel:false})
    }finally{this.setData({loading:false})}
  },
  async waitForFulfillment(outTradeNo){
    for(let i=0;i<8;i++){
      try{
        const res=await wx.cloud.callFunction({name:'aiAccount',data:{action:'orderStatus',outTradeNo}})
        const order=res&&res.result&&res.result.success?res.result.result:null
        if(order&&order.status==='fulfilled')return order
        if(order&&order.status==='refund_pending_review')return order
      }catch(error){}
      await sleep(1200)
    }
    return null
  },
  async buy(event){
    if(this.data.paying||this.data.loading)return
    if(!this.data.paymentSupported){wx.showModal({title:'当前环境不支持',content:'当前微信版本暂不能调用官方虚拟支付，请更新微信后重试。已有额度和免费记录仍可使用。',showCancel:false});return}
    if(!this.data.paymentConfigured){wx.showModal({title:'支付尚未配置',content:'购买服务暂不可用，请稍后刷新。已有额度和免费记录仍可使用。',showCancel:false});return}
    const productId=event.currentTarget.dataset.product
    if(!productId)return
    this.setData({paying:true})
    let stage='create-order'
    try{
      const info=wx.getAccountInfoSync()
      const loginAppId=info&&info.miniProgram&&info.miniProgram.appId
      if(!loginAppId)throw new Error('PAYMENT_APP_ID_REQUIRED')
      const login=await new Promise((resolve,reject)=>wx.login({timeout:10000,success:resolve,fail:reject}))
      if(!login||!login.code)throw new Error('PAYMENT_LOGIN_FAILED')
      const res=await wx.cloud.callFunction({name:'aiAccount',data:{action:'createOrder',productId,loginCode:login.code,loginAppId}})
      const order=res&&res.result&&res.result.success?res.result.result:null
      if(!order)throw new Error((res&&res.result&&res.result.error)||'PAYMENT_ORDER_FAILED')
      const payOptions={mode:order.mode,paySig:order.paySig,signData:order.signData,signature:order.signature}
      if(order.offerId)payOptions.offerId=order.offerId
      if(order.env!=null)payOptions.env=order.env
      if(!order||order.mode!=='short_series_goods'||!order.paySig||!order.signature||!order.signData)throw new Error('PAYMENT_ORDER_INVALID')
      stage='request-payment'
      await new Promise((resolve,reject)=>wx.requestVirtualPayment(Object.assign({},payOptions,{success:resolve,fail:reject})))
      stage='confirm'
      wx.showLoading({title:'确认到账中',mask:true})
      const settled=await this.waitForFulfillment(order.outTradeNo||order.orderid)
      wx.hideLoading()
      if(settled&&settled.status==='fulfilled'){
        wx.showToast({title:'额度已到账',icon:'success'})
        await this.refreshAll()
      }else if(settled&&settled.status==='refund_pending_review'){
        await this.refreshAll()
        wx.showModal({title:'退款处理中',content:'该订单正在处理退款，请勿重复支付。可通过本页反馈入口联系维护者。',showCancel:false})
      }else{
        await this.refreshAll()
        wx.showModal({title:'支付已提交',content:'支付结果正在确认，请勿重复购买。稍后刷新额度；如已扣款但持续未到账，可通过本页反馈入口联系维护者。',showCancel:false})
      }
    }catch(error){
      wx.hideLoading()
      const text=String(error&&error.errMsg||error&&error.message||error)
      const safeCode=/^PAYMENT_[A-Z_]+$/.test(text)?text:'PAYMENT_REQUEST_FAILED'
      console.warn('[quota] virtual payment failed',{stage,errorCode:safeCode,errorLength:text.length})
      if(!/cancel/i.test(text))wx.showModal({title:'支付未完成',content:/^PAYMENT_APP_(SECRET|ID)_/.test(safeCode)?'支付服务配置异常，请联系开发者修复后再试。本次未产生扣款。':paymentFailureCopy(stage),showCancel:false})
      if(stage!=='create-order')await this.loadOrders(true)
    }finally{this.setData({paying:false})}
  }
})
