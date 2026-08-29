const sharedCloud=require('../../utils/shared-cloud')
const fmt=require('../../utils/format')

const judgmentText={normal:'看起来正常',watch:'建议继续观察',abnormal:'我觉得有异常',unclear:'信息不足 / 无法判断'}
const outcomeText={recovered:'恢复正常',improved:'有所改善',unchanged:'没有明显变化',worse:'更严重了',contamination:'后续确认污染',other:'其他结果',unknown:'仍无法判断'}
const categoryText={image_review:'看图求助',operation_advice:'操作经验',contamination_state:'污染 / 状态判断',cell_resource_lead:'细胞资源线索'}
const resourceSuggestionLabels=['有相关培养经验','可以提供来源线索','建议联系正规细胞库','需要先确认检测 / MTA']
function failureDiaryEligible(caseData){return !!(caseData&&caseData.category!=='cell_resource_lead')}

function friendlyError(err){
  const code=String(err&&err.message||'HELP_CASE_LOAD_FAILED')
  const map={
    CLOUD_RUNTIME_UNAVAILABLE:'当前无法连接云端，请检查网络后重试。',
    HELP_ACCESS_DENIED:'你没有权限查看这条求助，可能需要从原分享卡片进入或先加入课题组。',
    HELP_CASE_NOT_FOUND:'这条求助已被作者撤回或不存在。',
    CONTENT_SECURITY_REJECTED:'提交内容未通过内容安全检查，请修改后再试。',
    CONTENT_SECURITY_UNAVAILABLE:'内容安全服务暂时不可用，请稍后重试。',
    SHARED_ACTION_CANCELLED:'你取消了这次提交。'
  }
  return map[code]||code
}

Page({
  data:{
    helpCaseId:'',shareToken:'',caseData:null,responses:[],posterUrl:'',loading:false,error:'',
    judgments:[
      {key:'normal',label:'🟢 看起来正常'},
      {key:'watch',label:'🟡 建议继续观察'},
      {key:'abnormal',label:'🔴 我觉得有异常'},
      {key:'unclear',label:'⚪ 信息不足 / 无法判断'}
    ],
    suggestionOptions:[
      {label:'再观察一天',selected:false},
      {label:'换液后再看',selected:false},
      {label:'检查培养条件',selected:false},
      {label:'回看消化 / 传代过程',selected:false},
      {label:'注意污染可能',selected:false},
      {label:'补拍更清楚的图片',selected:false}
    ],
    feedback:{judgment:'unclear',displayName:'',note:''},
    outcomes:[
      {key:'recovered',label:'🟢 恢复正常'},
      {key:'improved',label:'🌱 有所改善'},
      {key:'unchanged',label:'🟡 没明显变化'},
      {key:'worse',label:'🔴 更严重了'},
      {key:'contamination',label:'⚠️ 后续确认污染'},
      {key:'unknown',label:'⚪ 仍无法判断'},
      {key:'other',label:'其他'}
    ],
    resolution:{outcome:'recovered',actualAction:'',outcomeNote:''}
  },
  onLoad(options){this.setData({helpCaseId:options&&options.id||'',shareToken:options&&options.token||''})},
  onShow(){this.load()},
  async load(){
    if(!this.data.helpCaseId)return
    if(!sharedCloud.cloudReady()){this.setData({error:'当前无法连接云端，请检查网络后重试。'});return}
    this.setData({loading:true,error:''})
    try{
      const result=await sharedCloud.getHelpCase({helpCaseId:this.data.helpCaseId,shareToken:this.data.shareToken})
      const c=result&&result.case||null
      const responses=(result&&result.responses||[]).map(r=>Object.assign({},r,{judgmentText:judgmentText[r.judgment]||judgmentText.unclear,dateText:r.clientCreatedAt?fmt.formatDateTime(r.clientCreatedAt):''}))
      const patch={caseData:c?Object.assign({},c,{categoryText:categoryText[c.category]||categoryText.image_review,failureDiaryEligible:failureDiaryEligible(c)}):null,responses}
      if(c&&c.category==='cell_resource_lead')patch.suggestionOptions=resourceSuggestionLabels.map(label=>({label,selected:false}))
      this.setData(patch)
      if(c&&c.posterFileID)this.resolvePoster(c.posterFileID);else this.setData({posterUrl:''})
      if(c&&c.context&&c.context.cellName)wx.setNavigationBarTitle({title:`帮看 · ${c.context.cellName}`})
    }catch(err){this.setData({error:friendlyError(err)})}
    finally{this.setData({loading:false})}
  },
  resolvePoster(fileID){
    if(!fileID||!wx.cloud)return
    wx.cloud.getTempFileURL({fileList:[fileID],success:res=>{
      const item=res&&res.fileList&&res.fileList[0]
      if(item&&item.tempFileURL)this.setData({posterUrl:item.tempFileURL})
    }})
  },
  selectJudgment(e){this.setData({'feedback.judgment':e.currentTarget.dataset.key})},
  toggleSuggestion(e){
    const index=Number(e.currentTarget.dataset.index)
    this.setData({suggestionOptions:this.data.suggestionOptions.map((x,i)=>i===index?Object.assign({},x,{selected:!x.selected}):x)})
  },
  onFeedbackInput(e){this.setData({[`feedback.${e.currentTarget.dataset.key}`]:e.detail.value})},
  async submitFeedback(){
    if(!this.data.caseData||this.data.caseData.status==='resolved')return
    const suggestions=this.data.suggestionOptions.filter(x=>x.selected).map(x=>x.label)
    wx.showLoading({title:'正在提交',mask:true})
    try{
      await sharedCloud.addHelpFeedback({
        helpCaseId:this.data.helpCaseId,shareToken:this.data.shareToken,judgment:this.data.feedback.judgment,
        suggestions,note:this.data.feedback.note,displayName:this.data.feedback.displayName
      })
      wx.showToast({title:'建议已留下',icon:'success'})
      this.setData({'feedback.note':'',suggestionOptions:this.data.suggestionOptions.map(x=>Object.assign({},x,{selected:false}))})
      this.load()
    }catch(err){wx.showModal({title:'提交失败',content:friendlyError(err),showCancel:false})}
    finally{wx.hideLoading()}
  },
  selectOutcome(e){this.setData({'resolution.outcome':e.currentTarget.dataset.key})},
  onResolutionInput(e){this.setData({[`resolution.${e.currentTarget.dataset.key}`]:e.detail.value})},
  async resolveCase(){
    if(!this.data.caseData||!this.data.caseData.isOwner)return
    const canMakeDiary=failureDiaryEligible(this.data.caseData)
    const content=canMakeDiary?'这一步会把“后来怎么样了”与前面的同行判断连起来，成为以后可复用的真实案例，并自动生成一篇翻车日记。':'这一步会把后续结果与前面的资源线索和实际处理连起来，沉淀为可复用案例。'
    wx.showModal({title:'把后续结果沉淀下来？',content,confirmText:'保存结果',success:async res=>{
      if(!res.confirm)return
      wx.showLoading({title:'正在保存',mask:true})
      try{
        await sharedCloud.resolveHelpCase({helpCaseId:this.data.helpCaseId,outcome:this.data.resolution.outcome,actualAction:this.data.resolution.actualAction,outcomeNote:this.data.resolution.outcomeNote})
        await this.load()
        if(canMakeDiary){
          wx.showModal({title:'已形成案例',content:'Outcome 已和同行判断、实际处理连起来。现在可以把它整理成一篇可分享的翻车日记。',confirmText:'去看看',cancelText:'稍后',success:r=>{if(r.confirm)this.openFailureDiary()}})
        }else wx.showToast({title:'已沉淀为案例',icon:'success'})
      }catch(err){wx.showModal({title:'保存失败',content:friendlyError(err),showCancel:false})}
      finally{wx.hideLoading()}
    }})
  },
  openFailureDiary(){
    if(!this.data.helpCaseId||!failureDiaryEligible(this.data.caseData))return
    wx.navigateTo({url:`/pages/failure-card/failure-card?id=${encodeURIComponent(this.data.helpCaseId)}&token=${encodeURIComponent(this.data.shareToken||'')}`})
  },
  deleteCase(){
    if(!this.data.caseData||!this.data.caseData.isOwner)return
    wx.showModal({
      title:'删除并撤回这条求助？',
      content:'会删除这条 Help Case、所有同行回复和分享海报，原分享链接会立即失效；不会删除原 Cell / Record。此操作不可恢复。',
      confirmText:'删除撤回',confirmColor:'#B44A52',
      success:async res=>{
        if(!res.confirm)return
        wx.showLoading({title:'正在撤回',mask:true})
        try{
          await sharedCloud.deleteHelpCase({helpCaseId:this.data.helpCaseId})
          wx.showToast({title:'已撤回求助',icon:'success'})
          setTimeout(()=>wx.navigateBack({delta:1,fail:()=>wx.switchTab({url:'/pages/labs/labs'})}),300)
        }catch(err){wx.showModal({title:'撤回失败',content:friendlyError(err),showCancel:false})}
        finally{wx.hideLoading()}
      }
    })
  }
})
