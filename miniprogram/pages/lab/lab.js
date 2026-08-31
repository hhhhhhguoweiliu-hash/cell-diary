const sharedCloud=require('../../utils/shared-cloud')

const outcomeText={recovered:'恢复正常',improved:'有所改善',unchanged:'没有明显变化',worse:'更严重了',contamination:'后续确认污染',other:'其他结果',unknown:'仍无法判断'}
const categoryText={image_review:'看图求助',operation_advice:'操作经验',contamination_state:'污染 / 状态判断',cell_resource_lead:'细胞资源线索'}

Page({
  data:{labId:'',lab:null,cases:[],openCases:[],resolvedCases:[],loading:false,error:''},
  onLoad(options){this.setData({labId:options&&options.id||''})},
  onShow(){this.load()},
  async load(){
    if(!this.data.labId)return
    if(!sharedCloud.cloudReady()){this.setData({error:'当前无法连接云端，请检查网络后重试。'});return}
    this.setData({loading:true,error:''})
    try{
      const [lab,cases]=await Promise.all([sharedCloud.labDetail(this.data.labId),sharedCloud.listLabHelp(this.data.labId)])
      const enriched=(cases||[]).map(x=>Object.assign({},x,{outcomeText:outcomeText[x.outcome]||'',categoryText:categoryText[x.category]||categoryText.image_review}))
      this.setData({lab,cases:enriched,openCases:enriched.filter(x=>x.status!=='resolved'),resolvedCases:enriched.filter(x=>x.status==='resolved')})
      if(lab&&lab.name)wx.setNavigationBarTitle({title:lab.name})
    }catch(err){this.setData({error:String(err&&err.message||'课题组加载失败')})}
    finally{this.setData({loading:false})}
  },
  copyJoinCode(){
    if(!this.data.lab||!this.data.lab.joinCode)return
    wx.setClipboardData({data:String(this.data.lab.joinCode)})
  },
  openCase(e){wx.navigateTo({url:`/pages/help-case/help-case?id=${encodeURIComponent(e.currentTarget.dataset.id||'')}`})},
  goHelp(){
    wx.showModal({title:'从真实 Cell 发起求助',content:'请进入你正在培养的那批 Cell →「分享这批细胞」→「找人看看」，系统会自动带上细胞上下文并允许发布到课题组。',showCancel:false,confirmText:'知道了'})
  }
})
