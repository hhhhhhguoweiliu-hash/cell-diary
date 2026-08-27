const storage=require('../../utils/storage')
const fmt=require('../../utils/format')
const cloudSync=require('../../utils/cloud-sync')
const recordOperations=require('../../utils/record-operations')

const MODES={growth:'growth',help:'help',compare:'compare'}
const scoreText={good:'良好',watch:'观察',bad:'异常'}
const helpCategoryQuestions={
  image_review:['我这批细胞状态正常吗？','有没有人遇到过类似情况？','这批细胞还能继续养吗？'],
  operation_advice:['这个操作流程有没有需要注意的地方？','传代和铺板这样安排合适吗？','有没有更稳定的操作经验？'],
  contamination_state:['这种状态需要继续观察还是尽快处理？','有没有类似污染或脱落的经验？','我应该补充检查哪些信息？'],
  cell_resource_lead:['课题组附近有人培养这种细胞吗？','有没有可靠的细胞资源来源线索？','想联系有这类细胞经验的同学交流。']
}

function safeDecode(value){
  try{return decodeURIComponent(String(value||''))}catch(err){return String(value||'')}
}
function confluenceText(record){return record?`${Number(record.confluence||0)}%`:'-'}
function clampText(value,max=28){const s=String(value||'');return s.length>max?`${s.slice(0,max-1)}…`:s}
function operationText(record){return recordOperations.operationText(record)}

Page({
  data:{
    shared:false,sharedPosterUrl:'',sharedMeta:null,
    cellId:'',cell:null,records:[],mode:MODES.growth,
    scenes:[
      {key:MODES.growth,icon:'🌱',title:'分享成长',copy:'把这批细胞从早期到现在的变化整理成一篇成长日记'},
      {key:MODES.help,icon:'🆘',title:'找人看看',copy:'带着今天的图和上一张图，发给同门或实验室群求助'},
      {key:MODES.compare,icon:'🔬',title:'前后对比',copy:'选择两个时间点，突出处理前后或培养过程中的变化'}
    ],
    firstRecord:null,latestRecord:null,firstPhotoRecord:null,lastPhotoRecord:null,
    helpPreviousRecord:null,helpLatestRecord:null,
    helpCategories:[
      {key:'image_review',label:'看图求助'},
      {key:'operation_advice',label:'操作经验'},
      {key:'contamination_state',label:'污染 / 状态判断'},
      {key:'cell_resource_lead',label:'细胞资源线索'}
    ],
    helpCategory:'image_review',helpCategoryLabel:'看图求助',
    questionPresets:helpCategoryQuestions.image_review,
    question:'我这批细胞状态正常吗？',
    compareRecords:[],compareOptions:[],compareFromIndex:0,compareToIndex:0,
    tempFile:'',shareCloudFileID:'',cloudStatus:'正在生成分享内容…',
    helpCaseId:'',helpShareToken:'',helpCaseStatus:'',labPublishStatus:''
  },
  onLoad(options){
    if(options&&options.shared==='1'){
      const sharedMeta={
        mode:options.mode||MODES.growth,
        cellName:safeDecode(options.cellName),
        condition:safeDecode(options.condition),
        title:safeDecode(options.title),
        summary:safeDecode(options.summary),
        posterFileID:safeDecode(options.poster),
        helpCaseId:safeDecode(options.helpCaseId),
        helpToken:safeDecode(options.helpToken)
      }
      this.setData({shared:true,sharedMeta})
      wx.setNavigationBarTitle({title:'显微日记分享'})
      this.resolveSharedPoster(sharedMeta.posterFileID)
      return
    }

    const cellId=options&&options.cellId||''
    const cell=storage.getCell(cellId)
    if(!cell){wx.showModal({title:'分享内容不存在',content:'请从一批细胞的详情页进入分享。',showCancel:false,success:()=>wx.navigateBack()});return}
    const records=storage.getRecords(cellId).sort((a,b)=>a.createdAt-b.createdAt)
    const photoRecords=records.filter(r=>Array.isArray(r.images)&&r.images.length)
    const compareRecords=photoRecords.length>=2?photoRecords:records
    const compareOptions=compareRecords.map(r=>this.recordLabel(r,cell))
    const requestedMode=[MODES.growth,MODES.help,MODES.compare].includes(options&&options.mode)?options.mode:MODES.growth
    this.setData({
      cellId,cell,records,mode:requestedMode,
      firstRecord:records[0]||null,
      latestRecord:records[records.length-1]||null,
      firstPhotoRecord:photoRecords[0]||null,
      lastPhotoRecord:photoRecords[photoRecords.length-1]||null,
      helpPreviousRecord:photoRecords.length>1?photoRecords[photoRecords.length-2]:null,
      helpLatestRecord:photoRecords[photoRecords.length-1]||records[records.length-1]||null,
      compareRecords,compareOptions,compareFromIndex:0,compareToIndex:Math.max(0,compareRecords.length-1)
    })
    wx.setNavigationBarTitle({title:'分享这批细胞'})
  },
  onReady(){if(!this.data.shared)this.drawCard()},
  recordLabel(record,cell){
    if(!record)return '未选择'
    const day=cell&&cell.startedAt?`Day ${Math.max(1,fmt.daysBetween(cell.startedAt,record.createdAt)+1)}`:fmt.shortDate(record.createdAt)
    return `${day} · ${confluenceText(record)} · ${operationText(record)}`
  },
  dayLabel(record){return this.recordLabel(record,this.data.cell).split(' · ')[0]},
  loadImage(src){
    return new Promise(resolve=>{
      if(!src){resolve('');return}
      wx.getImageInfo({src,success:r=>resolve(r.path||''),fail:()=>resolve('')})
    })
  },
  selectMode(e){
    const mode=e.currentTarget.dataset.mode
    if(![MODES.growth,MODES.help,MODES.compare].includes(mode)||mode===this.data.mode)return
    this.setData({mode,tempFile:'',shareCloudFileID:'',cloudStatus:'正在生成分享内容…',helpCaseId:'',helpShareToken:'',helpCaseStatus:'',labPublishStatus:''},()=>this.drawCard())
  },
  selectQuestion(e){
    const question=e.currentTarget.dataset.value||this.data.question
    this.setData({question,tempFile:'',shareCloudFileID:'',cloudStatus:'正在更新求助卡…',helpCaseStatus:this.data.helpCaseId?'正在更新同一条问题…':'正在准备可回复的问题…'},()=>this.drawCard())
  },
  selectHelpCategory(e){
    const helpCategory=e.currentTarget.dataset.key||'image_review'
    const item=this.data.helpCategories.find(x=>x.key===helpCategory)||this.data.helpCategories[0]
    const questionPresets=helpCategoryQuestions[item.key]||helpCategoryQuestions.image_review
    this.setData({helpCategory:item.key,helpCategoryLabel:item.label,questionPresets,question:questionPresets[0],tempFile:'',shareCloudFileID:'',cloudStatus:'正在更新求助卡…',helpCaseStatus:this.data.helpCaseId?'正在更新同一条问题…':'正在准备可回复的问题…'},()=>this.drawCard())
  },
  onQuestionInput(e){this.setData({question:e.detail.value})},
  onQuestionBlur(){this.setData({tempFile:'',shareCloudFileID:'',cloudStatus:'正在更新求助卡…',helpCaseStatus:this.data.helpCaseId?'正在更新同一条问题…':'正在准备可回复的问题…'},()=>this.drawCard())},
  onCompareFromChange(e){this.setData({compareFromIndex:Number(e.detail.value),tempFile:'',shareCloudFileID:'',cloudStatus:'正在更新对比卡…'},()=>this.drawCard())},
  onCompareToChange(e){this.setData({compareToIndex:Number(e.detail.value),tempFile:'',shareCloudFileID:'',cloudStatus:'正在更新对比卡…'},()=>this.drawCard())},
  drawWrapped(ctx,text,x,y,maxWidth,lineHeight,maxLines=2){
    const chars=String(text||'').split('');let line='',lineNo=0
    for(let i=0;i<chars.length;i++){
      const test=line+chars[i]
      if(ctx.measureText&&ctx.measureText(test).width>maxWidth&&line){
        ctx.fillText(line,x,y+lineNo*lineHeight);line=chars[i];lineNo++
        if(lineNo>=maxLines-1)break
      }else line=test
    }
    if(lineNo<maxLines)ctx.fillText(clampText(line,36),x,y+lineNo*lineHeight)
  },
  async drawCard(){
    if(!this.data.cell)return
    if(this.data.mode===MODES.help)return this.drawHelpCard()
    if(this.data.mode===MODES.compare)return this.drawCompareCard()
    return this.drawGrowthCard()
  },
  baseCanvas(){
    const ctx=wx.createCanvasContext('shareCanvas',this)
    ctx.setFillStyle('#F2F7F3');ctx.fillRect(0,0,340,540)
    ctx.setFillStyle('#245C45');ctx.fillRect(0,0,340,82)
    ctx.setFillStyle('#FFFFFF');ctx.setFontSize(14);ctx.fillText('显微日记 · MICRO DIARY',22,31)
    ctx.setFontSize(11);ctx.setGlobalAlpha(.82);ctx.fillText('把真实培养过程变成可以分享的经验',22,56);ctx.setGlobalAlpha(1)
    return ctx
  },
  drawImageOrPlaceholder(ctx,path,x,y,w,h,label){
    if(path)ctx.drawImage(path,x,y,w,h)
    else{ctx.setFillStyle('#E5ECE8');ctx.fillRect(x,y,w,h);ctx.setFillStyle('#7E8D85');ctx.setFontSize(11);ctx.fillText(label,x+22,y+Math.round(h/2)+4)}
  },
  async drawGrowthCard(){
    const {cell,records,firstRecord,latestRecord,firstPhotoRecord,lastPhotoRecord}=this.data
    const firstSrc=firstPhotoRecord&&firstPhotoRecord.images&&firstPhotoRecord.images[0]
    const lastSrc=lastPhotoRecord&&lastPhotoRecord.images&&lastPhotoRecord.images[0]
    const [firstPath,lastPath]=await Promise.all([this.loadImage(firstSrc),this.loadImage(lastSrc)])
    const ctx=this.baseCanvas()
    ctx.setFillStyle('#213028');ctx.setFontSize(23);ctx.fillText(clampText(cell.alias||cell.name,18),22,119)
    ctx.setFillStyle('#718179');ctx.setFontSize(11);ctx.fillText(clampText(`${cell.name} · 当前 P${cell.passage||'-'} · ${cell.condition||'未填条件'}`,42),22,141)

    const leftX=22,rightX=176,imageY=166,imageW=142,imageH=112
    this.drawImageOrPlaceholder(ctx,firstPath,leftX,imageY,imageW,imageH,'暂无早期图片')
    this.drawImageOrPlaceholder(ctx,lastPath,rightX,imageY,imageW,imageH,'暂无近期图片')
    ctx.setFillStyle('#5B6E63');ctx.setFontSize(11);ctx.fillText(firstPhotoRecord?this.dayLabel(firstPhotoRecord):'开始',leftX,imageY+132)
    ctx.setTextAlign('right');ctx.fillText(lastPhotoRecord?this.dayLabel(lastPhotoRecord):'现在',rightX+imageW,imageY+132);ctx.setTextAlign('left')
    ctx.setFillStyle('#245C45');ctx.setFontSize(18);ctx.fillText('→',163,imageY+61)

    ctx.setFillStyle('#FFFFFF');ctx.fillRect(22,320,296,118)
    ctx.setFillStyle('#213028');ctx.setFontSize(21);ctx.fillText(confluenceText(firstRecord),40,355)
    ctx.setFontSize(11);ctx.setFillStyle('#7B8A82');ctx.fillText('起始汇合',40,375)
    ctx.setFillStyle('#213028');ctx.setFontSize(21);ctx.fillText(confluenceText(latestRecord),133,355)
    ctx.setFontSize(11);ctx.setFillStyle('#7B8A82');ctx.fillText('最近汇合',133,375)
    ctx.setFillStyle('#213028');ctx.setFontSize(21);ctx.fillText(String(records.length),230,355)
    ctx.setFontSize(11);ctx.setFillStyle('#7B8A82');ctx.fillText('累计记录',230,375)
    const passages=records.filter(r=>recordOperations.hasOperation(r,'传代')).length
    const photos=records.reduce((sum,r)=>sum+(Array.isArray(r.images)?r.images.length:0),0)
    ctx.setFillStyle('#5F7167');ctx.setFontSize(11);ctx.fillText(`显微图片 ${photos} 张 · 传代记录 ${passages} 次`,40,411)

    ctx.setFillStyle('#7A8981');ctx.setFontSize(10)
    const start=firstRecord?fmt.formatDate(firstRecord.createdAt):(cell.startedAt||fmt.formatDate(cell.createdAt))
    const end=latestRecord?fmt.formatDate(latestRecord.createdAt):fmt.formatDate()
    ctx.fillText(`${start} → ${end}`,22,511)
    ctx.setTextAlign('right');ctx.fillText('把你的细胞养成一篇日记',318,511);ctx.setTextAlign('left')
    ctx.draw(false,()=>setTimeout(()=>this.exportCanvas(),120))
  },
  async drawHelpCard(){
    const {cell,helpPreviousRecord,helpLatestRecord,question}=this.data
    const prevSrc=helpPreviousRecord&&helpPreviousRecord.images&&helpPreviousRecord.images[0]
    const latestSrc=helpLatestRecord&&helpLatestRecord.images&&helpLatestRecord.images[0]
    const [prevPath,latestPath]=await Promise.all([this.loadImage(prevSrc),this.loadImage(latestSrc)])
    const ctx=this.baseCanvas()
    ctx.setFillStyle('#A95122');ctx.setFontSize(12);ctx.fillText(`🆘 ${this.data.helpCategoryLabel}`,22,112)
    ctx.setFillStyle('#213028');ctx.setFontSize(22);ctx.fillText(clampText(cell.alias||cell.name,18),22,139)
    ctx.setFillStyle('#718179');ctx.setFontSize(11);ctx.fillText(clampText(`${cell.name} · P${(helpLatestRecord&&helpLatestRecord.passage)||cell.passage||'-'} · ${(helpLatestRecord&&helpLatestRecord.condition)||cell.condition||'未填条件'}`,42),22,160)

    const leftX=22,rightX=176,imageY=184,imageW=142,imageH=108
    this.drawImageOrPlaceholder(ctx,prevPath,leftX,imageY,imageW,imageH,'上一张暂无图')
    this.drawImageOrPlaceholder(ctx,latestPath,rightX,imageY,imageW,imageH,'今天暂无图')
    ctx.setFillStyle('#5B6E63');ctx.setFontSize(10);ctx.fillText(helpPreviousRecord?this.dayLabel(helpPreviousRecord):'上一次',leftX,imageY+126)
    ctx.setTextAlign('right');ctx.fillText(helpLatestRecord?this.dayLabel(helpLatestRecord):'今天',rightX+imageW,imageY+126);ctx.setTextAlign('left')

    ctx.setFillStyle('#FFF8F2');ctx.fillRect(22,336,296,104)
    ctx.setFillStyle('#7D472A');ctx.setFontSize(11);ctx.fillText('我想问',38,360)
    ctx.setFillStyle('#213028');ctx.setFontSize(15);this.drawWrapped(ctx,question||'我这批细胞状态正常吗？',38,387,260,22,2)
    if(helpLatestRecord){
      ctx.setFillStyle('#5F7167');ctx.setFontSize(10)
      ctx.fillText(`今天：汇合 ${confluenceText(helpLatestRecord)} · ${operationText(helpLatestRecord)} · ${scoreText[helpLatestRecord.score]||'未评级'}`,38,426)
    }
    ctx.setFillStyle('#7A8981');ctx.setFontSize(10);ctx.fillText('回答会留在这批 Cell 上，并等待后续结果验证',22,511)
    ctx.setTextAlign('right');ctx.fillText('显微日记',318,511);ctx.setTextAlign('left')
    ctx.draw(false,()=>setTimeout(()=>this.exportCanvas(),120))
  },
  async drawCompareCard(){
    const {cell,compareRecords,compareFromIndex,compareToIndex}=this.data
    const from=compareRecords[compareFromIndex]||null,to=compareRecords[compareToIndex]||null
    const fromSrc=from&&from.images&&from.images[0],toSrc=to&&to.images&&to.images[0]
    const [fromPath,toPath]=await Promise.all([this.loadImage(fromSrc),this.loadImage(toSrc)])
    const ctx=this.baseCanvas()
    ctx.setFillStyle('#213028');ctx.setFontSize(22);ctx.fillText(`${clampText(cell.name,16)} · 前后对比`,22,122)
    ctx.setFillStyle('#718179');ctx.setFontSize(11);ctx.fillText('把处理前后 / 培养前后的变化放在同一张图里',22,145)

    const leftX=22,rightX=176,imageY=174,imageW=142,imageH=122
    this.drawImageOrPlaceholder(ctx,fromPath,leftX,imageY,imageW,imageH,'起始时间点')
    this.drawImageOrPlaceholder(ctx,toPath,rightX,imageY,imageW,imageH,'结束时间点')
    ctx.setFillStyle('#245C45');ctx.setFontSize(18);ctx.fillText('→',163,imageY+67)
    ctx.setFillStyle('#213028');ctx.setFontSize(13);ctx.fillText(from?this.dayLabel(from):'起始',leftX,320)
    ctx.setTextAlign('right');ctx.fillText(to?this.dayLabel(to):'结束',rightX+imageW,320);ctx.setTextAlign('left')

    ctx.setFillStyle('#FFFFFF');ctx.fillRect(22,348,296,92)
    ctx.setFillStyle('#213028');ctx.setFontSize(23);ctx.fillText(confluenceText(from),42,383)
    ctx.setFontSize(10);ctx.setFillStyle('#7B8A82');ctx.fillText(from?clampText(operationText(from),10):'起始',42,405)
    ctx.setFillStyle('#245C45');ctx.setFontSize(18);ctx.fillText('→',157,387)
    ctx.setFillStyle('#213028');ctx.setFontSize(23);ctx.fillText(confluenceText(to),222,383)
    ctx.setFontSize(10);ctx.setFillStyle('#7B8A82');ctx.fillText(to?clampText(operationText(to),10):'结束',222,405)
    ctx.setFillStyle('#7A8981');ctx.setFontSize(10);ctx.fillText('一眼看见变化，也方便把问题发给别人讨论',22,511)
    ctx.setTextAlign('right');ctx.fillText('显微日记',318,511);ctx.setTextAlign('left')
    ctx.draw(false,()=>setTimeout(()=>this.exportCanvas(),120))
  },
  exportCanvas(){
    wx.canvasToTempFilePath({
      canvasId:'shareCanvas',width:340,height:540,destWidth:680,destHeight:1080,
      success:r=>{
        this.setData({tempFile:r.tempFilePath,cloudStatus:'图片已生成，正在准备可点击微信卡片…'})
        this.uploadSharePoster(r.tempFilePath)
      },
      fail:()=>this.setData({cloudStatus:'分享图片生成失败，请重试'})
    },this)
  },
  uploadSharePoster(filePath){
    if(!filePath||!wx.cloud||!(getApp&&getApp().globalData&&getApp().globalData.cloudAvailable)){
      this.setData({cloudStatus:'图片分享已就绪；微信卡片将使用文字落地页'})
      if(this.data.mode===MODES.help&&cloudSync.available())this.ensureHelpCase('')
      else if(this.data.mode===MODES.help)this.setData({helpCaseStatus:'联网后才能收集师兄师姐的评价与建议'})
      return
    }
    const cloudPath=`cell-diary-shares/${this.data.cellId}/${Date.now()}_${this.data.mode}.png`
    wx.cloud.uploadFile({
      cloudPath,filePath,
      success:res=>{
        const fileID=res.fileID||''
        this.setData({shareCloudFileID:fileID,cloudStatus:fileID?'可点击微信卡片已准备好':'图片分享已就绪'})
        if(this.data.mode===MODES.help)this.ensureHelpCase(fileID)
      },
      fail:err=>{
        console.warn('Share poster cloud upload skipped:',err)
        this.setData({shareCloudFileID:'',cloudStatus:'图片分享已就绪；微信卡片将使用文字落地页'})
        if(this.data.mode===MODES.help)this.ensureHelpCase('')
      }
    })
  },
  helpPayload(posterFileID=''){
    const r=this.data.helpLatestRecord,prev=this.data.helpPreviousRecord,cell=this.data.cell
    return {
      category:this.data.helpCategory||'image_review',question:this.data.question||'我这批细胞状态正常吗？',posterFileID,
      originCellId:cell&&cell.id||'',originRecordId:r&&r.id||'',
      context:{
        cellName:cell&&cell.name||'',passage:(r&&r.passage)||(cell&&cell.passage)||'',condition:(r&&r.condition)||(cell&&cell.condition)||'',
        confluence:r?Number(r.confluence||0):null,operation:r?operationText(r):'',score:r&&r.score||'',morphology:r&&r.morphology||'',
        dayLabel:r?this.dayLabel(r):'',previousDayLabel:prev?this.dayLabel(prev):'',createdAt:r&&r.createdAt||Date.now()
      }
    }
  },
  async ensureHelpCase(posterFileID=''){
    if(this.data.mode!==MODES.help||!cloudSync.available()||!this.data.cell)return
    this.setData({helpCaseStatus:this.data.helpCaseId?'正在更新同一条问题…':'正在建立可回复的问题…'})
    try{
      if(this.data.helpCaseId){
        await cloudSync.updateHelpCase(Object.assign({helpCaseId:this.data.helpCaseId},this.helpPayload(posterFileID)))
        this.setData({helpCaseStatus:'问题已更新 · 对方点击原分享也会看到最新内容'})
        return
      }
      const result=await cloudSync.publishHelpCase(this.helpPayload(posterFileID))
      this.setData({helpCaseId:result.helpCaseId||'',helpShareToken:result.shareToken||'',helpCaseStatus:'已建立可回复的问题 · 对方点击后可以直接给建议'})
    }catch(err){
      console.warn('Help case create/update failed:',err)
      this.setData({helpCaseStatus:`求助反馈暂未建立：${String(err&&err.message||'HELP_CASE_FAILED')}`})
    }
  },
  async publishToLab(){
    if(this.data.mode!==MODES.help)return
    if(!cloudSync.available()){wx.showToast({title:'当前无法连接课题组',icon:'none'});return}
    if(!this.data.helpCaseId){await this.ensureHelpCase(this.data.shareCloudFileID||'')}
    if(!this.data.helpCaseId){wx.showToast({title:'请稍后再试',icon:'none'});return}
    wx.showLoading({title:'正在读取课题组',mask:true})
    try{
      const labs=await cloudSync.myLabs()||[]
      wx.hideLoading()
      if(!labs.length){
        wx.showModal({title:'还没有课题组',content:'先创建或加入课题组，再把这条真实问题沉淀到组内。',confirmText:'去课题组',success:r=>{if(r.confirm)wx.navigateTo({url:'/pages/labs/labs'})}})
        return
      }
      const assign=async lab=>{
        wx.showLoading({title:'正在发布',mask:true})
        try{
          await cloudSync.assignHelpCaseToLab({helpCaseId:this.data.helpCaseId,labId:lab.labId})
          this.setData({labPublishStatus:`已发布到「${lab.name}」`})
          wx.showToast({title:'已发布到课题组',icon:'success'})
        }catch(err){wx.showModal({title:'发布失败',content:String(err&&err.message||'LAB_PUBLISH_FAILED'),showCancel:false})}
        finally{wx.hideLoading()}
      }
      if(labs.length===1){await assign(labs[0]);return}
      wx.showActionSheet({itemList:labs.slice(0,6).map(x=>x.name),success:r=>{const lab=labs[r.tapIndex];if(lab)assign(lab)}})
    }catch(err){wx.hideLoading();wx.showModal({title:'课题组加载失败',content:String(err&&err.message||'LAB_LOAD_FAILED'),showCancel:false})}
  },
  openMyHelpCase(){
    if(!this.data.helpCaseId)return
    wx.navigateTo({url:`/pages/help-case/help-case?id=${encodeURIComponent(this.data.helpCaseId)}&token=${encodeURIComponent(this.data.helpShareToken||'')}`})
  },
  openSharedHelp(){
    const m=this.data.sharedMeta||{}
    if(!m.helpCaseId)return
    wx.navigateTo({url:`/pages/help-case/help-case?id=${encodeURIComponent(m.helpCaseId)}&token=${encodeURIComponent(m.helpToken||'')}`})
  },
  resolveSharedPoster(fileID){
    if(!fileID||!wx.cloud)return
    wx.cloud.getTempFileURL({fileList:[fileID],success:res=>{
      const item=res&&res.fileList&&res.fileList[0]
      if(item&&item.tempFileURL)this.setData({sharedPosterUrl:item.tempFileURL})
    }})
  },
  shareTitle(){
    if(this.data.shared){return this.data.sharedMeta&&this.data.sharedMeta.title||'来自显微日记的一份细胞记录'}
    const {cell,mode,compareRecords,compareFromIndex,compareToIndex}=this.data
    if(!cell)return '显微日记'
    if(mode===MODES.help)return `帮我看看这批 ${cell.name} 怎么了`
    if(mode===MODES.compare){
      const from=compareRecords[compareFromIndex],to=compareRecords[compareToIndex]
      return `${cell.name} · ${from?this.dayLabel(from):'前'} → ${to?this.dayLabel(to):'后'}`
    }
    const span=this.data.records.length>1&&this.data.firstRecord&&this.data.latestRecord?Math.max(1,fmt.daysBetween(this.data.firstRecord.createdAt,this.data.latestRecord.createdAt)+1):1
    return `${cell.name} · 我的 ${span} 天培养日记`
  },
  shareSummary(){
    if(this.data.shared)return this.data.sharedMeta&&this.data.sharedMeta.summary||''
    const {mode,records,helpLatestRecord,question,compareRecords,compareFromIndex,compareToIndex}=this.data
    if(mode===MODES.help)return `${clampText(question,28)} · ${helpLatestRecord?`汇合 ${confluenceText(helpLatestRecord)}，${operationText(helpLatestRecord)}`:'想请你帮我看看'}`
    if(mode===MODES.compare){
      const from=compareRecords[compareFromIndex],to=compareRecords[compareToIndex]
      return `${from?`${this.dayLabel(from)} ${confluenceText(from)}`:'前'} → ${to?`${this.dayLabel(to)} ${confluenceText(to)}`:'后'}`
    }
    return `累计记录 ${records.length} 次 · 把这批细胞从第一天一直记录到现在`
  },
  buildSharePath(){
    if(this.data.shared){
      const m=this.data.sharedMeta||{}
      const params=[`shared=1`,`mode=${encodeURIComponent(m.mode||MODES.growth)}`,`cellName=${encodeURIComponent(m.cellName||'')}`,`condition=${encodeURIComponent(m.condition||'')}`,`title=${encodeURIComponent(m.title||'')}`,`summary=${encodeURIComponent(m.summary||'')}`]
      if(m.posterFileID)params.push(`poster=${encodeURIComponent(m.posterFileID)}`)
      if(m.helpCaseId)params.push(`helpCaseId=${encodeURIComponent(m.helpCaseId)}`)
      if(m.helpToken)params.push(`helpToken=${encodeURIComponent(m.helpToken)}`)
      return `/pages/share/share?${params.join('&')}`
    }
    const {cell,mode,shareCloudFileID,helpCaseId,helpShareToken}=this.data
    const params=[
      'shared=1',
      `mode=${encodeURIComponent(mode)}`,
      `cellName=${encodeURIComponent(cell&&cell.name||'')}`,
      `condition=${encodeURIComponent(cell&&cell.condition||'')}`,
      `title=${encodeURIComponent(this.shareTitle())}`,
      `summary=${encodeURIComponent(this.shareSummary())}`
    ]
    if(shareCloudFileID)params.push(`poster=${encodeURIComponent(shareCloudFileID)}`)
    if(mode===MODES.help&&helpCaseId)params.push(`helpCaseId=${encodeURIComponent(helpCaseId)}`)
    if(mode===MODES.help&&helpShareToken)params.push(`helpToken=${encodeURIComponent(helpShareToken)}`)
    return `/pages/share/share?${params.join('&')}`
  },
  onShareAppMessage(){
    return {title:this.shareTitle(),path:this.buildSharePath(),imageUrl:this.data.shared?(this.data.sharedPosterUrl||''):(this.data.tempFile||'')}
  },
  onShareTimeline(){
    const path=this.buildSharePath();const query=path.includes('?')?path.split('?')[1]:''
    return {title:this.shareTitle(),query,imageUrl:this.data.shared?(this.data.sharedPosterUrl||''):(this.data.tempFile||'')}
  },
  shareImage(){
    if(!this.data.tempFile){wx.showToast({title:'分享内容生成中',icon:'none'});return}
    if(typeof wx.showShareImageMenu==='function')wx.showShareImageMenu({path:this.data.tempFile})
    else wx.saveImageToPhotosAlbum({filePath:this.data.tempFile,success:()=>wx.showToast({title:'已保存到相册',icon:'success'})})
  },
  copyText(){
    const {cell,mode,records,firstRecord,latestRecord,helpLatestRecord,question,compareRecords,compareFromIndex,compareToIndex}=this.data
    if(!cell)return
    let text=''
    if(mode===MODES.help){
      text=`🆘 ${this.data.helpCategoryLabel} · ${cell.name}\n${cell.name} · P${(helpLatestRecord&&helpLatestRecord.passage)||cell.passage||'-'} · ${(helpLatestRecord&&helpLatestRecord.condition)||cell.condition||'-'}\n${question||'我这批细胞状态正常吗？'}\n${helpLatestRecord?`今天汇合度：${confluenceText(helpLatestRecord)}\n今天操作：${operationText(helpLatestRecord)}\n状态：${scoreText[helpLatestRecord.score]||'未评级'}`:''}\n—— 显微日记`
    }else if(mode===MODES.compare){
      const from=compareRecords[compareFromIndex],to=compareRecords[compareToIndex]
      text=`🔬 ${cell.name} · 前后对比\n${from?`${this.dayLabel(from)}：${confluenceText(from)} · ${operationText(from)}`:'前'}\n→\n${to?`${this.dayLabel(to)}：${confluenceText(to)} · ${operationText(to)}`:'后'}\n—— 显微日记`
    }else{
      text=records.length?`🌱 ${cell.alias||cell.name} · 我的细胞成长日记\n${cell.name} · 当前 P${cell.passage||'-'} · ${cell.condition||'-'}\n${this.dayLabel(firstRecord)} ${confluenceText(firstRecord)} → ${this.dayLabel(latestRecord)} ${confluenceText(latestRecord)}\n累计记录 ${records.length} 次，显微图片 ${records.reduce((sum,r)=>sum+(Array.isArray(r.images)?r.images.length:0),0)} 张\n—— 显微日记`:`🌱 ${cell.alias||cell.name} · 我的细胞成长日记\n这批细胞刚刚开始记录。\n—— 显微日记`
    }
    wx.setClipboardData({data:text})
  },
  startMyCell(){
    const name=this.data.sharedMeta&&this.data.sharedMeta.cellName||''
    wx.navigateTo({url:`/pages/cell-add/cell-add?prefillName=${encodeURIComponent(name)}&fromShare=1`})
  }
})
