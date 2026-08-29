const sharedCloud=require('../../utils/shared-cloud')
const helpHistory=require('../../utils/help-history')

const outcomeText={
  recovered:'恢复正常',improved:'有所改善',unchanged:'没有明显变化',worse:'更严重了',
  contamination:'后续确认污染',other:'其他结果',unknown:'仍无法判断'
}
const judgmentText={normal:'看起来正常',watch:'建议继续观察',abnormal:'认为有异常',unclear:'信息不足'}

function safe(value,max=80){const s=String(value==null?'':value).trim();return s.length>max?`${s.slice(0,max-1)}…`:s}
function friendly(err){
  const code=String(err&&err.message||'FAILURE_DIARY_LOAD_FAILED')
  const map={
    CLOUD_RUNTIME_UNAVAILABLE:'当前无法连接云端，请检查网络后重试。',
    HELP_ACCESS_DENIED:'你没有权限查看这篇翻车日记，请从原分享进入。',
    HELP_CASE_NOT_FOUND:'这条案例已被作者撤回或不存在。'
  }
  return map[code]||code
}
function aggregate(responses){
  const counts={normal:0,watch:0,abnormal:0,unclear:0}
  ;(responses||[]).forEach(r=>{if(counts[r.judgment]!==undefined)counts[r.judgment]++})
  return Object.keys(counts).filter(k=>counts[k]>0).map(k=>`${counts[k]} 人${judgmentText[k]}`).join(' · ')||'当时还没有同行判断'
}
function historyToken(helpCaseId){
  const item=helpHistory.list().find(x=>x&&x.helpCaseId===helpCaseId)
  return item&&item.shareToken||''
}

Page({
  data:{
    helpCaseId:'',shareToken:'',caseData:null,responses:[],posterUrl:'',tempFile:'',loading:false,error:'',
    outcomeLabel:'',judgmentSummary:'',suggestionSummary:'',isResolved:false,canReshare:false
  },
  onLoad(options){
    const helpCaseId=options&&options.id||''
    const shareToken=options&&options.token||historyToken(helpCaseId)
    this.setData({helpCaseId,shareToken,canReshare:!!shareToken})
    this.updateShareMenu(!!shareToken)
  },
  updateShareMenu(enabled){
    if(enabled&&typeof wx.showShareMenu==='function')wx.showShareMenu({menus:['shareAppMessage','shareTimeline']})
    else if(!enabled&&typeof wx.hideShareMenu==='function')wx.hideShareMenu()
  },
  onShow(){this.load()},
  async load(){
    if(!this.data.helpCaseId)return
    if(!sharedCloud.cloudReady()){this.setData({error:'当前无法连接云端，请检查网络后重试。'});return}
    this.setData({loading:true,error:''})
    try{
      const result=await sharedCloud.getHelpCase({helpCaseId:this.data.helpCaseId,shareToken:this.data.shareToken})
      const c=result&&result.case||null
      const responses=result&&result.responses||[]
      if(!c)throw new Error('HELP_CASE_NOT_FOUND')
      if(c.category==='cell_resource_lead'){
        this.updateShareMenu(false)
        this.setData({caseData:c,responses,isResolved:false,canReshare:false,error:'细胞资源线索属于联系与来源信息，不进入翻车日记。'})
        return
      }
      if(c.status!=='resolved'){
        this.updateShareMenu(false)
        this.setData({caseData:c,responses,isResolved:false,canReshare:false,error:'这条求助还没有补充 Outcome，暂时不能生成翻车日记。'})
        return
      }
      const suggestions=[]
      responses.forEach(r=>(r.suggestions||[]).forEach(x=>{if(x&&!suggestions.includes(x))suggestions.push(x)}))
      const token=this.data.shareToken||historyToken(this.data.helpCaseId)
      this.setData({
        caseData:c,responses,isResolved:true,shareToken:token,canReshare:!!token,
        outcomeLabel:outcomeText[c.outcome]||'已补充结果',
        judgmentSummary:aggregate(responses),
        suggestionSummary:suggestions.slice(0,4).join(' · ')
      })
      this.updateShareMenu(!!token)
      wx.setNavigationBarTitle({title:`翻车日记 · ${c.context&&c.context.cellName||'实验案例'}`})
      if(c.posterFileID)await this.resolvePoster(c.posterFileID)
      this.drawShareCard()
    }catch(err){this.setData({error:friendly(err)})}
    finally{this.setData({loading:false})}
  },
  resolvePoster(fileID){
    if(!fileID||!wx.cloud)return Promise.resolve('')
    return new Promise(resolve=>wx.cloud.getTempFileURL({fileList:[fileID],success:res=>{
      const item=res&&res.fileList&&res.fileList[0]
      const url=item&&item.tempFileURL||''
      this.setData({posterUrl:url});resolve(url)
    },fail:()=>resolve('')}))
  },
  loadImage(src){
    return new Promise(resolve=>{
      if(!src){resolve('');return}
      wx.getImageInfo({src,success:r=>resolve(r.path||''),fail:()=>resolve('')})
    })
  },
  wrap(ctx,text,x,y,maxWidth,lineHeight,maxLines){
    const chars=String(text||'').split('');let line='',row=0
    for(let i=0;i<chars.length;i++){
      const test=line+chars[i]
      if(ctx.measureText&&ctx.measureText(test).width>maxWidth&&line){
        ctx.fillText(line,x,y+row*lineHeight);line=chars[i];row++
        if(row>=maxLines-1)break
      }else line=test
    }
    if(row<maxLines)ctx.fillText(safe(line,34),x,y+row*lineHeight)
  },
  async drawShareCard(){
    const c=this.data.caseData
    if(!c||c.status!=='resolved'||c.category==='cell_resource_lead')return
    const imagePath=await this.loadImage(this.data.posterUrl)
    const ctx=wx.createCanvasContext('failureCanvas',this)
    ctx.setFillStyle('#F7F4EE');ctx.fillRect(0,0,340,620)
    ctx.setFillStyle('#7C3F35');ctx.fillRect(0,0,340,84)
    ctx.setFillStyle('#FFFFFF');ctx.setFontSize(15);ctx.fillText('显微日记 · 翻车日记',22,32)
    ctx.setFontSize(11);ctx.setGlobalAlpha(.86);ctx.fillText('一次翻车，留下一次可复用经验',22,57);ctx.setGlobalAlpha(1)

    ctx.setFillStyle('#243029');ctx.setFontSize(23);ctx.fillText(safe(c.context&&c.context.cellName||'实验案例',18),22,118)
    ctx.setFillStyle('#7B817D');ctx.setFontSize(11);ctx.fillText(safe(`${c.context&&c.context.dayLabel||''} · P${c.context&&c.context.passage||'-'} · ${c.context&&c.context.condition||'-'}`,44),22,140)

    if(imagePath)ctx.drawImage(imagePath,22,160,296,150)
    else{ctx.setFillStyle('#E7E4DD');ctx.fillRect(22,160,296,150);ctx.setFillStyle('#8B8A84');ctx.setFontSize(11);ctx.fillText('原求助卡片',132,240)}

    ctx.setFillStyle('#FFFFFF');ctx.fillRect(22,328,296,218)
    ctx.setFillStyle('#8A5A50');ctx.setFontSize(11);ctx.fillText('当时发生了什么',38,354)
    ctx.setFillStyle('#27342C');ctx.setFontSize(14);this.wrap(ctx,c.question,38,378,264,20,2)
    ctx.setFillStyle('#8A5A50');ctx.setFontSize(11);ctx.fillText('大家当时怎么判断',38,424)
    ctx.setFillStyle('#4B5D53');ctx.setFontSize(11);this.wrap(ctx,this.data.judgmentSummary,38,446,264,18,2)
    ctx.setFillStyle('#8A5A50');ctx.setFontSize(11);ctx.fillText('我后来怎么做',38,482)
    ctx.setFillStyle('#4B5D53');ctx.setFontSize(11);this.wrap(ctx,c.actualAction||'未填写具体处理',38,504,264,18,2)
    ctx.setFillStyle('#7C3F35');ctx.setFontSize(15);ctx.fillText(`结果：${this.data.outcomeLabel}`,38,536)

    ctx.setFillStyle('#7D807D');ctx.setFontSize(10);ctx.fillText('同行判断 ≠ 最终真值 · Outcome 才闭环',22,590)
    ctx.setTextAlign('right');ctx.fillText('显微日记',318,590);ctx.setTextAlign('left')
    ctx.draw(false,()=>setTimeout(()=>this.exportCanvas(),120))
  },
  exportCanvas(){
    wx.canvasToTempFilePath({canvasId:'failureCanvas',fileType:'png',quality:1,success:r=>this.setData({tempFile:r.tempFilePath||''})},this)
  },
  shareImage(){
    if(!this.data.tempFile){wx.showToast({title:'分享图生成中',icon:'none'});return}
    if(typeof wx.showShareImageMenu==='function')wx.showShareImageMenu({path:this.data.tempFile})
    else wx.showToast({title:'请使用右上角转发',icon:'none'})
  },
  copyText(){
    const c=this.data.caseData;if(!c)return
    const cell=c.context&&c.context.cellName||'这批细胞'
    const text=`💥 ${cell} · 翻车日记\n\n发生了什么：${c.question||'-'}\n大家当时怎么判断：${this.data.judgmentSummary}\n我后来怎么做：${c.actualAction||'未填写'}\n后来怎么样：${this.data.outcomeLabel}${c.outcomeNote?` · ${c.outcomeNote}`:''}\n\n—— 显微日记`
    wx.setClipboardData({data:text})
  },
  openOriginal(){
    wx.navigateTo({url:`/pages/help-case/help-case?id=${encodeURIComponent(this.data.helpCaseId)}&token=${encodeURIComponent(this.data.shareToken)}`})
  },
  startMyCell(){
    const name=this.data.caseData&&this.data.caseData.context&&this.data.caseData.context.cellName||''
    wx.navigateTo({url:`/pages/cell-add/cell-add?prefillName=${encodeURIComponent(name)}&fromShare=1`})
  },
  sharePath(){return `/pages/failure-card/failure-card?id=${encodeURIComponent(this.data.helpCaseId)}&token=${encodeURIComponent(this.data.shareToken)}`},
  onShareAppMessage(){
    const c=this.data.caseData||{};const cell=c.context&&c.context.cellName||'这批细胞'
    if(!this.data.canReshare)return {title:`${cell} · 翻车日记`,path:'/pages/index/index'}
    return {title:`${cell} 后来怎么样了｜翻车日记`,path:this.sharePath(),imageUrl:this.data.tempFile||this.data.posterUrl||''}
  },
  onShareTimeline(){
    const c=this.data.caseData||{};const cell=c.context&&c.context.cellName||'这批细胞'
    if(!this.data.canReshare)return {title:`${cell} · 翻车日记`}
    const path=this.sharePath();return {title:`${cell} 后来怎么样了｜翻车日记`,query:path.split('?')[1]||'',imageUrl:this.data.tempFile||this.data.posterUrl||''}
  }
})
