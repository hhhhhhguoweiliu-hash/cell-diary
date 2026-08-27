Page({
  data:{
    loading:true,
    confirming:false,
    error:'',
    challengeId:'',
    deviceLabel:'网页版',
    browserLabel:'',
    expiresAt:0,
    confirmed:false,
    cancelled:false
  },
  onLoad(options){
    const challengeId=String(options&&options.scene||options&&options.challengeId||'').trim()
    this.setData({challengeId})
    if(!challengeId){
      this.setData({loading:false,error:'登录请求无效，请回到电脑重新生成二维码。'})
      return
    }
    this.inspect()
  },
  call(action,data={}){
    if(!wx.cloud)return Promise.reject(new Error('CLOUD_UNAVAILABLE'))
    return wx.cloud.callFunction({name:'webAuth',data:Object.assign({action},data)}).then(res=>{
      const payload=res&&res.result||{}
      if(!payload.success)throw new Error(payload.error||'WEB_AUTH_FAILED')
      return payload.result||{}
    })
  },
  async inspect(){
    try{
      const result=await this.call('inspect',{challengeId:this.data.challengeId})
      this.setData({
        loading:false,
        deviceLabel:result.deviceLabel||'网页版',
        browserLabel:result.browserLabel||'',
        expiresAt:Number(result.expiresAt||0),
        confirmed:result.status==='confirmed'||result.status==='consumed'
      })
    }catch(err){
      this.setData({loading:false,error:this.messageFor(err&&err.message)})
    }
  },
  async confirmLogin(){
    if(this.data.confirming||this.data.confirmed)return
    this.setData({confirming:true,error:''})
    try{
      await this.call('confirm',{challengeId:this.data.challengeId})
      this.setData({confirming:false,confirmed:true})
      wx.showToast({title:'登录已确认',icon:'success'})
    }catch(err){
      this.setData({confirming:false,error:this.messageFor(err&&err.message)})
    }
  },
  async cancelLogin(){
    if(this.data.confirming||this.data.confirmed)return
    this.setData({confirming:true,error:''})
    try{await this.call('cancel',{challengeId:this.data.challengeId})}catch(err){}
    this.setData({confirming:false,cancelled:true})
  },
  backHome(){wx.reLaunch({url:'/pages/index/index'})},
  messageFor(code){
    const map={
      WEB_LOGIN_NOT_FOUND:'这次登录请求不存在，请回到电脑重新生成二维码。',
      WEB_LOGIN_EXPIRED:'二维码已过期，请回到电脑刷新二维码。',
      WEB_LOGIN_CANCELLED:'这次登录已经取消。',
      WEB_LOGIN_ALREADY_USED:'这次登录已经完成，请回到电脑查看。',
      MINI_OPENID_REQUIRED:'暂时无法识别微信身份，请稍后重试。',
      CLOUD_UNAVAILABLE:'云服务暂时不可用，请稍后重试。'
    }
    return map[code]||'暂时无法确认网页版登录，请稍后重试。'
  }
})
