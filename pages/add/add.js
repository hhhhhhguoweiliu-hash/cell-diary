const storage=require('../../utils/storage')
const fmt=require('../../utils/format')
const visionAI=require('../../utils/vision-ai')
const scoreText={good:'良好',watch:'观察',bad:'异常'}

function clone(value){return value?JSON.parse(JSON.stringify(value)):value}
function visionObservations(ai){return ai&&Array.isArray(ai.visionObservations)?ai.visionObservations:[]}
function withObservation(ai,observation){
  const next=ai&&typeof ai==='object'?clone(ai):{type:'microscopy-vision',visionObservations:[]}
  next.type='microscopy-vision'
  const list=visionObservations(next).filter(x=>Number(x.imageIndex)!==Number(observation.imageIndex))
  list.push(observation)
  next.visionObservations=list.sort((a,b)=>Number(a.imageIndex)-Number(b.imageIndex))
  return next
}
function patchObservation(ai,imageIndex,patch){
  if(!ai)return ai
  const next=clone(ai)
  next.visionObservations=visionObservations(next).map(item=>Number(item.imageIndex)===Number(imageIndex)?Object.assign({},item,patch):item)
  return next
}
function numberOrNull(value){
  if(value===null||value===undefined||String(value).trim()==='')return null
  const n=Number(value);return Number.isFinite(n)?n:null
}
function viewOf(raw){
  raw=raw||{}
  const observation=raw.observation||{}
  const conf=observation.estimatedConfluence||{}
  const morphology=observation.morphology||{}
  const interpretation=raw.interpretation||{}
  const record=raw.record||{}
  const oldConf=numberOrNull(raw.estimatedConfluence)
  const nestedConf=numberOrNull(conf.value)
  return {
    visibleFacts:Array.isArray(observation.visibleFacts)&&observation.visibleFacts.length?observation.visibleFacts:(raw.summary?[raw.summary]:[]),
    confluenceValue:nestedConf!==null?nestedConf:oldConf,
    confluenceRange:conf.range||((oldConf!==null)?`${oldConf}%`:'信息不足'),
    confluenceConfidence:conf.confidence||'',
    morphologyDescription:morphology.description||raw.morphology||'信息不足',
    morphologyConfidence:morphology.confidence||'',
    distribution:observation.distribution||raw.distribution||'',
    possibleTrend:interpretation.possibleTrend||'',
    needsReview:Array.isArray(interpretation.needsReview)?interpretation.needsReview:(Array.isArray(raw.attentionPoints)?raw.attentionPoints:[]),
    suggestedNote:record.suggestedNote||raw.suggestedNote||raw.summary||'',
    limitation:raw.limitation||raw.uncertainty||''
  }
}
function emptyVision(index=-1){return {loading:false,result:null,view:null,imageIndex:index,feedback:'',providerText:'',error:'',errorDetail:''}}

Page({
  data:{
    cellId:'',cell:null,latestRecord:null,
    conditions:['常氧','缺氧','处理组','对照组','其他'],
    morphologies:['正常','铺路石样','梭形','圆缩','极化明显','碎片增多','状态不均一','其他'],
    operations:['无操作','换液','传代','铺板','冻存','复苏','加药','转染','染色/成像','其他'],
    quickOperations:['无操作','换液','传代','加药','染色/成像'],
    nextActions:['','换液','传代','加药','观察/拍照','其他'],
    quickNextActions:['换液','传代','加药','观察/拍照'],
    quickDays:[{label:'明天',days:1},{label:'2天后',days:2},{label:'3天后',days:3},{label:'1周后',days:7}],
    recordTags:[{label:'处理前',selected:false},{label:'处理后',selected:false},{label:'对照',selected:false},{label:'复测',selected:false},{label:'关键节点',selected:false}],
    correctionReasonOptions:[{label:'汇合度估计',selected:false},{label:'形态判断',selected:false},{label:'提醒过度',selected:false},{label:'其他',selected:false}],
    aiCorrection:{visible:false,confluence:'',morphology:'',note:''},
    aiVision:emptyVision(),
    form:{passage:'',condition:'',experimentGroup:'',tags:[],isKey:false,confluence:70,morphology:'',medium:'',operation:'无操作',score:'good',contamination:false,detachment:false,images:[],note:'',ai:null,nextActionType:'',nextActionDate:''}
  },
  onLoad(options){
    const cell=storage.getCell(options.cellId||'')
    if(!cell){wx.showModal({title:'无法记录',content:'请先建立细胞档案。',showCancel:false,success:()=>wx.navigateBack()});return}
    const latest=storage.getRecords(cell.id).sort((a,b)=>b.createdAt-a.createdAt)[0]||null
    const latestRecord=latest?Object.assign({},latest,{dateText:fmt.formatDateTime(latest.createdAt),scoreText:scoreText[latest.score]||'未评级'}):null
    this.setData({cellId:cell.id,cell,latestRecord,form:Object.assign({},this.data.form,{passage:cell.passage||'',condition:cell.condition||'',experimentGroup:cell.experimentGroup||'',medium:cell.medium||'',nextActionType:cell.nextActionType||'',nextActionDate:cell.nextActionDate||''})})
  },
  onInput(e){this.setData({[`form.${e.currentTarget.dataset.key}`]:e.detail.value})},
  onSwitch(e){this.setData({[`form.${e.currentTarget.dataset.key}`]:e.detail.value})},
  onConditionChange(e){this.setData({'form.condition':this.data.conditions[e.detail.value]})},
  onMorphologyChange(e){this.setData({'form.morphology':this.data.morphologies[e.detail.value]})},
  setOperation(op){
    const currentOp=this.data.form.operation,currentPassage=String(this.data.form.passage||''),cellPassage=String((this.data.cell&&this.data.cell.passage)||'')
    const patch={'form.operation':op}
    if(op==='传代'&&currentOp!=='传代'&&currentPassage!=='')patch['form.passage']=String(Number(currentPassage)+1)
    else if(currentOp==='传代'&&op!=='传代'&&cellPassage!=='')patch['form.passage']=cellPassage
    this.setData(patch)
  },
  onOperationChange(e){this.setOperation(this.data.operations[e.detail.value])},
  selectOperation(e){this.setOperation(e.currentTarget.dataset.value)},
  toggleTag(e){
    const index=Number(e.currentTarget.dataset.index)
    const options=this.data.recordTags.map((item,i)=>i===index?Object.assign({},item,{selected:!item.selected}):item)
    this.setData({recordTags:options,'form.tags':options.filter(x=>x.selected).map(x=>x.label)})
  },
  onNextActionChange(e){this.setData({'form.nextActionType':this.data.nextActions[e.detail.value]})},
  selectNextAction(e){this.setData({'form.nextActionType':e.currentTarget.dataset.value})},
  onDateChange(e){this.setData({'form.nextActionDate':e.detail.value})},
  setQuickDate(e){const d=new Date();d.setDate(d.getDate()+Number(e.currentTarget.dataset.days||0));this.setData({'form.nextActionDate':fmt.formatDate(d)})},
  clearReminder(){this.setData({'form.nextActionType':'','form.nextActionDate':''});wx.showToast({title:'已取消下一次提醒',icon:'none'})},
  onConfluenceChange(e){this.setData({'form.confluence':e.detail.value})},
  selectScore(e){this.setData({'form.score':e.currentTarget.dataset.value})},
  reuseLast(){
    const r=this.data.latestRecord;if(!r)return
    this.setData({'form.confluence':Number(r.confluence||0),'form.morphology':r.morphology||'','form.condition':r.condition||this.data.form.condition,'form.experimentGroup':r.experimentGroup||this.data.form.experimentGroup,'form.medium':r.medium||this.data.form.medium,'form.score':r.score||'good'})
    wx.showToast({title:'已沿用上次状态',icon:'none'})
  },
  chooseImage(){
    const remain=4-this.data.form.images.length
    wx.chooseMedia({count:remain,mediaType:['image'],sourceType:['album','camera'],sizeType:['compressed'],success:async res=>{
      const current=[...this.data.form.images]
      for(const file of res.tempFiles){try{current.push(await this.saveFile(file.tempFilePath))}catch(err){current.push(file.tempFilePath)}}
      this.setData({'form.images':current.slice(0,4)})
    }})
  },
  saveFile(tempFilePath){return new Promise((resolve,reject)=>wx.saveFile({tempFilePath,success:r=>resolve(r.savedFilePath),fail:reject}))},
  previewImage(e){wx.previewImage({current:e.currentTarget.dataset.src,urls:this.data.form.images})},
  removeImage(e){
    const index=Number(e.currentTarget.dataset.index),images=[...this.data.form.images],removed=images.splice(index,1)[0]
    const patch={'form.images':images}
    const existing=visionObservations(this.data.form.ai)
    if(existing.length){
      const shifted=existing.filter(item=>Number(item.imageIndex)!==index).map(item=>Number(item.imageIndex)>index?Object.assign({},item,{imageIndex:Number(item.imageIndex)-1}):item)
      patch['form.ai']=shifted.length?Object.assign({},clone(this.data.form.ai),{visionObservations:shifted}):null
    }
    const active=this.data.aiVision.imageIndex
    if(active===index)patch.aiVision=emptyVision()
    else if(active>index)patch['aiVision.imageIndex']=active-1
    this.setData(patch)
    if(removed&&removed.indexOf('wxfile://')===0)wx.removeSavedFile({filePath:removed})
  },
  async analyzeImage(e){
    if(this.data.aiVision.loading)return
    const index=Number(e.currentTarget.dataset.index||0),filePath=this.data.form.images[index]
    if(!filePath){wx.showToast({title:'先选择显微图片',icon:'none'});return}
    if(!visionAI.isAvailable()){wx.showToast({title:'云开发尚未启用',icon:'none'});return}
    this.setData({aiVision:Object.assign(emptyVision(index),{loading:true}),aiCorrection:{visible:false,confluence:'',morphology:'',note:''},correctionReasonOptions:this.data.correctionReasonOptions.map(x=>Object.assign({},x,{selected:false}))})
    wx.showLoading({title:'AI正在看图',mask:true})
    try{
      const response=await visionAI.analyzeImage({filePath,cell:this.data.cell,form:this.data.form})
      const analysis=response.analysis||{},view=viewOf(analysis)
      const observation={provider:response.provider||'',model:response.model||'',schemaVersion:response.schemaVersion||'vision-v0.3',analyzedAt:response.analyzedAt||Date.now(),imageIndex:index,prediction:analysis,feedback:'',applied:false}
      const nextAI=withObservation(this.data.form.ai,observation)
      this.setData({aiVision:{loading:false,result:analysis,view,imageIndex:index,feedback:'',providerText:`${response.provider||'Vision API'} · ${response.model||''}`,error:'',errorDetail:''},'form.ai':nextAI})
    }catch(err){
      console.warn('Microscope AI failed:',err)
      const message=String(err&&err.message||'VISION_ANALYZE_FAILED');let friendly='AI看图调用失败'
      if(message.includes('FUNCTION_NOT_FOUND')||message.includes('analyzeMicroscope'))friendly='AI看图云函数尚未部署'
      else if(message.includes('IMAGE_TOO_LARGE'))friendly='图片超过 10MB'
      else if(message.includes('VISION_API_KEY_MISSING')||message.includes('TOKENHUB_API_KEY_MISSING'))friendly='AI看图密钥尚未配置'
      else if(message.includes('401'))friendly='AI Key 认证失败'
      else if(message.includes('402'))friendly='模型未开通或账户额度不足'
      else if(message.includes('404')||message.toLowerCase().includes('model'))friendly='模型或 API 地址不匹配'
      else if(message.includes('TIMEOUT'))friendly='AI响应超时'
      this.setData({aiVision:Object.assign(emptyVision(index),{error:friendly,errorDetail:message})})
      wx.showToast({title:friendly,icon:'none'})
    }finally{wx.hideLoading()}
  },
  copyAIError(){const text=String(this.data.aiVision.errorDetail||'');if(text)wx.setClipboardData({data:text})},
  applyAIObservation(){
    const view=this.data.aiVision.view,index=this.data.aiVision.imageIndex
    if(!view||index<0)return
    const currentObservation=visionObservations(this.data.form.ai).find(item=>Number(item.imageIndex)===Number(index)),patch={}
    if(view.confluenceValue!==null)patch['form.confluence']=Math.max(0,Math.min(100,Math.round(view.confluenceValue)))
    if(view.morphologyDescription&&this.data.morphologies.includes(view.morphologyDescription))patch['form.morphology']=view.morphologyDescription
    if(view.suggestedNote&&!(currentObservation&&currentObservation.applied)){
      const current=String(this.data.form.note||'').trim(),aiNote=`AI辅助观察（图${index+1}）：${view.suggestedNote}`
      patch['form.note']=current?`${current}\n${aiNote}`:aiNote
    }
    patch['form.ai']=patchObservation(this.data.form.ai,index,{applied:true,appliedAt:Date.now()})
    this.setData(patch);wx.showToast({title:'已填入，可继续修改',icon:'none'})
  },
  setAIFeedback(e){
    const feedback=e.currentTarget.dataset.value,index=this.data.aiVision.imageIndex
    const ai=patchObservation(this.data.form.ai,index,{feedback,feedbackAt:Date.now()})
    const patch={'aiVision.feedback':feedback,'form.ai':ai}
    if(feedback==='inaccurate'){
      patch.aiCorrection={visible:true,confluence:String(this.data.form.confluence||''),morphology:this.data.form.morphology||'',note:''}
      patch.correctionReasonOptions=this.data.correctionReasonOptions.map(x=>Object.assign({},x,{selected:false}))
    }else patch['aiCorrection.visible']=false
    this.setData(patch)
  },
  toggleCorrectionReason(e){
    const index=Number(e.currentTarget.dataset.index)
    this.setData({correctionReasonOptions:this.data.correctionReasonOptions.map((item,i)=>i===index?Object.assign({},item,{selected:!item.selected}):item)})
  },
  onAICorrectionInput(e){this.setData({[`aiCorrection.${e.currentTarget.dataset.key}`]:e.detail.value})},
  cancelAICorrection(){this.setData({'aiCorrection.visible':false})},
  saveAICorrection(){
    const index=this.data.aiVision.imageIndex
    if(index<0)return
    const reasons=this.data.correctionReasonOptions.filter(x=>x.selected).map(x=>x.label)
    const correction={reasons,confluence:numberOrNull(this.data.aiCorrection.confluence),morphology:String(this.data.aiCorrection.morphology||'').trim(),note:String(this.data.aiCorrection.note||'').trim(),correctedAt:Date.now()}
    const ai=patchObservation(this.data.form.ai,index,{feedback:'inaccurate',feedbackAt:Date.now(),correction})
    const patch={'form.ai':ai,'aiVision.feedback':'inaccurate','aiCorrection.visible':false}
    if(correction.confluence!==null)patch['form.confluence']=Math.max(0,Math.min(100,Math.round(correction.confluence)))
    if(correction.morphology&&this.data.morphologies.includes(correction.morphology))patch['form.morphology']=correction.morphology
    this.setData(patch)
    wx.showToast({title:'修正已记录',icon:'success'})
  },
  save(){
    try{
      const form=clone(this.data.form),observations=visionObservations(form.ai)
      if(form.ai&&observations.length){
        form.ai.userFinal={confluence:Number(form.confluence||0),morphology:form.morphology||'',note:form.note||''}
        form.ai.visionObservations=observations.map(item=>{
          const view=viewOf(item.prediction||{}),corrected=[]
          if(view.confluenceValue!==null&&Number(form.confluence)!==Number(view.confluenceValue))corrected.push('confluence')
          if(view.morphologyDescription&&form.morphology&&form.morphology!==view.morphologyDescription)corrected.push('morphology')
          return Object.assign({},item,{correctedFields:corrected})
        })
        form.ai.savedAt=Date.now()
      }
      const rec=storage.addObservation(this.data.cellId,form)
      wx.showToast({title:'今日状态已记录',icon:'success'})
      setTimeout(()=>wx.navigateBack({delta:1,fail:()=>wx.redirectTo({url:`/pages/detail/detail?id=${rec.id}`})}),350)
    }catch(err){wx.showToast({title:'保存失败',icon:'none'})}
  }
})
