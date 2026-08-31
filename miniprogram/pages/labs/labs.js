const sharedCloud=require('../../utils/shared-cloud')
const helpHistory=require('../../utils/help-history')
const fmt=require('../../utils/format')

const outcomeText={recovered:'恢复正常',improved:'有所改善',unchanged:'没有明显变化',worse:'更严重了',contamination:'后续确认污染',other:'其他结果',unknown:'仍无法判断'}
const categoryText={image_review:'看图求助',operation_advice:'操作经验',contamination_state:'污染 / 状态判断',cell_resource_lead:'细胞资源线索'}

function prompt(title,placeholderText,content=''){
  return new Promise(resolve=>wx.showModal({title,editable:true,content,placeholderText,confirmText:'确定',success:r=>resolve(r.confirm?String(r.content||'').trim():''),fail:()=>resolve('')}))
}
function friendlyError(err){
  const code=String(err&&err.message||'')
  const map={CLOUD_RUNTIME_UNAVAILABLE:'当前无法连接云端，请检查网络后重试。',SHARED_ACTION_CANCELLED:'你取消了这次操作。',CONTENT_SECURITY_REJECTED:'填写内容未通过内容安全检查，请修改后再试。',CONTENT_SECURITY_UNAVAILABLE:'内容安全服务暂时不可用，请稍后重试。'}
  return map[code]||code||'课题组加载失败'
}

Page({
  data:{labs:[],myHelp:[],openHelp:[],resolvedHelp:[],loading:false,error:'',cloudReady:false},
  onShow(){this.load()},
  async load(){
    const history=helpHistory.list()
    const local=history.map(x=>Object.assign({},x,{status:x.resolved?'resolved':'open',statusText:x.resolved?'已补结果':'待后续',dateText:x.createdAt?fmt.formatDate(x.createdAt):'',outcomeText:outcomeText[x.outcome]||'',categoryText:categoryText[x.category]||categoryText.image_review}))
    if(!sharedCloud.cloudReady()){
      this.setData({cloudReady:false,labs:[],myHelp:local,openHelp:local.filter(x=>x.status!=='resolved'),resolvedHelp:local.filter(x=>x.status==='resolved'),error:'当前无法连接云端；本机求助索引仍可查看。请检查网络后重试。'})
      return
    }
    this.setData({cloudReady:true,loading:true,error:''})
    try{
      const labsPromise=sharedCloud.myLabs().catch(()=>[])
      const helpPromise=Promise.all(history.map(async item=>{
        try{
          const result=await sharedCloud.getHelpCase({helpCaseId:item.helpCaseId,shareToken:item.shareToken||''})
          const c=result&&result.case
          if(!c)return null
          return Object.assign({},item,c,{shareToken:item.shareToken||'',cellName:c.context&&c.context.cellName||item.cellName||'',question:c.question||item.question||'',statusText:c.status==='resolved'?'已沉淀结果':'等待回复 / 后续',dateText:c.clientCreatedAt?fmt.formatDate(c.clientCreatedAt):(item.createdAt?fmt.formatDate(item.createdAt):''),outcomeText:outcomeText[c.outcome]||'',categoryText:categoryText[c.category]||categoryText.image_review})
        }catch(err){
          const message=String(err&&err.message||'')
          if(message==='HELP_CASE_NOT_FOUND'){helpHistory.remove(item.helpCaseId);return null}
          return Object.assign({},item,{status:item.resolved?'resolved':'open',statusText:'暂时无法同步',dateText:item.createdAt?fmt.formatDate(item.createdAt):'',outcomeText:outcomeText[item.outcome]||'',categoryText:categoryText[item.category]||categoryText.image_review,syncError:true})
        }
      }))
      const [labs,myHelpRaw]=await Promise.all([labsPromise,helpPromise])
      const myHelp=(myHelpRaw||[]).filter(Boolean).sort((a,b)=>Number(b.clientCreatedAt||b.createdAt||0)-Number(a.clientCreatedAt||a.createdAt||0))
      this.setData({labs:labs||[],myHelp,openHelp:myHelp.filter(x=>x.status!=='resolved'),resolvedHelp:myHelp.filter(x=>x.status==='resolved')})
    }catch(err){this.setData({error:friendlyError(err)})}
    finally{this.setData({loading:false})}
  },
  async createLab(){
    const name=await prompt('创建课题组','例如：XXX实验室 / 王老师课题组')
    if(!name)return
    const displayName=await prompt('你在组内怎么显示？','例如：刘师兄 / 小郭','')
    wx.showLoading({title:'正在创建',mask:true})
    try{
      const lab=await sharedCloud.createLab({name,displayName:displayName||'发起人'})
      wx.showToast({title:'课题组已创建',icon:'success'})
      if(lab&&lab.labId)wx.navigateTo({url:`/pages/lab/lab?id=${encodeURIComponent(lab.labId)}`})
      else this.load()
    }catch(err){wx.showModal({title:'创建失败',content:friendlyError(err),showCancel:false})}
    finally{wx.hideLoading()}
  },
  async joinLab(){
    const joinCode=await prompt('加入课题组','输入师兄师姐发给你的 6 位加入码')
    if(!joinCode)return
    const displayName=await prompt('你在组内怎么显示？','例如：研一小王 / 陈师妹','')
    wx.showLoading({title:'正在加入',mask:true})
    try{
      const lab=await sharedCloud.joinLab({joinCode,displayName:displayName||'成员'})
      wx.showToast({title:'已加入',icon:'success'})
      if(lab&&lab.labId)wx.navigateTo({url:`/pages/lab/lab?id=${encodeURIComponent(lab.labId)}`})
      else this.load()
    }catch(err){
      const message=String(err&&err.message||'JOIN_LAB_FAILED')
      wx.showModal({title:'加入失败',content:message==='LAB_NOT_FOUND'?'没有找到这个课题组，请检查加入码。':friendlyError(err),showCancel:false})
    }finally{wx.hideLoading()}
  },
  openLab(e){wx.navigateTo({url:`/pages/lab/lab?id=${encodeURIComponent(e.currentTarget.dataset.id||'')}`})},
  openHelp(e){
    const item=this.data.myHelp.find(x=>x.helpCaseId===e.currentTarget.dataset.id)
    if(!item)return
    wx.navigateTo({url:`/pages/help-case/help-case?id=${encodeURIComponent(item.helpCaseId)}&token=${encodeURIComponent(item.shareToken||'')}`})
  },
  goSettings(){wx.navigateTo({url:'/pages/settings/settings'})}
})
