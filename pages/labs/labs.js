const cloudSync=require('../../utils/cloud-sync')

function prompt(title,placeholderText,content=''){
  return new Promise(resolve=>wx.showModal({title,editable:true,content,placeholderText,confirmText:'确定',success:r=>resolve(r.confirm?String(r.content||'').trim():''),fail:()=>resolve('')}))
}

Page({
  data:{labs:[],loading:false,error:''},
  onShow(){this.load()},
  async load(){
    if(!cloudSync.available()){this.setData({labs:[],error:'课题组需要云开发能力，当前环境尚未连接。'});return}
    this.setData({loading:true,error:''})
    try{this.setData({labs:await cloudSync.myLabs()||[]})}
    catch(err){this.setData({error:String(err&&err.message||'课题组加载失败')})}
    finally{this.setData({loading:false})}
  },
  async createLab(){
    const name=await prompt('创建课题组','例如：XXX实验室 / 王老师课题组')
    if(!name)return
    const displayName=await prompt('你在组内怎么显示？','例如：刘师兄 / 小郭','')
    wx.showLoading({title:'正在创建',mask:true})
    try{
      const lab=await cloudSync.createLab({name,displayName:displayName||'发起人'})
      wx.showToast({title:'课题组已创建',icon:'success'})
      if(lab&&lab.labId)wx.navigateTo({url:`/pages/lab/lab?id=${encodeURIComponent(lab.labId)}`})
      else this.load()
    }catch(err){wx.showModal({title:'创建失败',content:String(err&&err.message||'CREATE_LAB_FAILED'),showCancel:false})}
    finally{wx.hideLoading()}
  },
  async joinLab(){
    const joinCode=await prompt('加入课题组','输入师兄师姐发给你的 6 位加入码')
    if(!joinCode)return
    const displayName=await prompt('你在组内怎么显示？','例如：研一小王 / 陈师妹','')
    wx.showLoading({title:'正在加入',mask:true})
    try{
      const lab=await cloudSync.joinLab({joinCode,displayName:displayName||'成员'})
      wx.showToast({title:'已加入',icon:'success'})
      if(lab&&lab.labId)wx.navigateTo({url:`/pages/lab/lab?id=${encodeURIComponent(lab.labId)}`})
      else this.load()
    }catch(err){
      const message=String(err&&err.message||'JOIN_LAB_FAILED')
      wx.showModal({title:'加入失败',content:message==='LAB_NOT_FOUND'?'没有找到这个课题组，请检查加入码。':message,showCancel:false})
    }finally{wx.hideLoading()}
  },
  openLab(e){wx.navigateTo({url:`/pages/lab/lab?id=${encodeURIComponent(e.currentTarget.dataset.id||'')}`})}
})
