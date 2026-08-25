const storage=require('../../utils/storage')
const fmt=require('../../utils/format')

// Mini-program release policy: AI is intentionally disabled here.
// Existing AI utilities/cloud functions remain in the repository for future Web/App use.
const scoreText={good:'良好',watch:'观察',bad:'异常'}

function clone(value){return value?JSON.parse(JSON.stringify(value)):value}
function numberOr(value,fallback){const n=Number(value);return Number.isFinite(n)?n:fallback}
function uniqueRecordDays(records){return new Set((records||[]).map(r=>fmt.formatDate(r.createdAt))).size}
function milestoneKey(cellId,type){return `cell_diary_share_prompt_v1_${cellId}_${type}`}

Page({
  data:{
    cellId:'',cell:null,latestRecord:null,customConditionVisible:false,
    conditions:['常氧','缺氧','处理组','对照组','其他'],
    morphologies:['正常','铺路石样','梭形','圆缩','极化明显','碎片增多','状态不均一','其他'],
    operations:['无操作','换液','传代','铺板','冻存','复苏','加药','转染','染色/成像','其他'],
    quickOperations:['无操作','换液','传代','加药','染色/成像'],
    nextActions:['','换液','传代','加药','观察/拍照','其他'],
    quickNextActions:['换液','传代','加药','观察/拍照'],
    quickDays:[{label:'明天',days:1},{label:'2天后',days:2},{label:'3天后',days:3},{label:'1周后',days:7}],
    recordTags:[{label:'处理前',selected:false},{label:'处理后',selected:false},{label:'对照',selected:false},{label:'复测',selected:false},{label:'关键节点',selected:false}],
    form:{passage:'',condition:'',experimentGroup:'',tags:[],isKey:false,confluence:70,morphology:'',medium:'',operation:'无操作',score:'good',contamination:false,detachment:false,images:[],note:'',ai:null,nextActionType:'',nextActionDate:''}
  },
  onLoad(options){
    const cell=storage.getCell(options.cellId||'')
    if(!cell){wx.showModal({title:'无法记录',content:'请先建立细胞档案。',showCancel:false,success:()=>wx.navigateBack()});return}
    const latest=storage.getRecords(cell.id).sort((a,b)=>b.createdAt-a.createdAt)[0]||null
    const latestRecord=latest?Object.assign({},latest,{dateText:fmt.formatDateTime(latest.createdAt),scoreText:scoreText[latest.score]||'未评级'}):null
    const inheritedCondition=(latest&&latest.condition)||cell.condition||''
    const customConditionVisible=inheritedCondition==='其他'||(inheritedCondition&&!this.data.conditions.includes(inheritedCondition))
    const inherited={
      passage:(latest&&latest.passage)||cell.passage||'',
      condition:inheritedCondition==='其他'?'':inheritedCondition,
      experimentGroup:(latest&&latest.experimentGroup)||cell.experimentGroup||'',
      confluence:latest?numberOr(latest.confluence,70):70,
      morphology:(latest&&latest.morphology)||'',
      medium:(latest&&latest.medium)||cell.medium||'',
      score:(latest&&latest.score)||'good',
      nextActionType:cell.nextActionType||'',
      nextActionDate:cell.nextActionDate||''
    }
    this.setData({cellId:cell.id,cell,latestRecord,customConditionVisible,form:Object.assign({},this.data.form,inherited)})
  },
  onInput(e){this.setData({[`form.${e.currentTarget.dataset.key}`]:e.detail.value})},
  onSwitch(e){this.setData({[`form.${e.currentTarget.dataset.key}`]:e.detail.value})},
  onCustomConditionInput(e){this.setData({'form.condition':e.detail.value})},
  onConditionChange(e){
    const selected=this.data.conditions[e.detail.value]
    if(selected==='其他')this.setData({customConditionVisible:true,'form.condition':''})
    else this.setData({customConditionVisible:false,'form.condition':selected})
  },
  onMorphologyChange(e){this.setData({'form.morphology':this.data.morphologies[e.detail.value]})},
  setOperation(op){
    const currentOp=this.data.form.operation,currentPassage=String(this.data.form.passage||''),cellPassage=String((this.data.cell&&this.data.cell.passage)||'')
    const patch={'form.operation':op}
    if(op==='传代'&&currentOp!=='传代'&&currentPassage!==''&&Number.isFinite(Number(currentPassage)))patch['form.passage']=String(Number(currentPassage)+1)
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
    const condition=r.condition||this.data.form.condition
    const customConditionVisible=condition==='其他'||(condition&&!this.data.conditions.includes(condition))
    this.setData({
      customConditionVisible,
      'form.confluence':numberOr(r.confluence,70),
      'form.morphology':r.morphology||'',
      'form.condition':condition==='其他'?'':condition,
      'form.experimentGroup':r.experimentGroup||this.data.form.experimentGroup,
      'form.medium':r.medium||this.data.form.medium,
      'form.score':r.score||'good',
      'form.passage':r.passage||this.data.form.passage
    })
    wx.showToast({title:'已沿用上次记录',icon:'none'})
  },
  chooseImage(){
    const remain=4-this.data.form.images.length
    if(remain<=0)return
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
    this.setData({'form.images':images})
    if(removed&&removed.indexOf('wxfile://')===0)wx.removeSavedFile({filePath:removed})
  },
  finishAfterSave(form){
    const records=storage.getRecords(this.data.cellId).sort((a,b)=>a.createdAt-b.createdAt)
    const dayCount=uniqueRecordDays(records)
    let prompt=null
    if(form.score==='bad'||form.contamination||form.detachment){
      prompt={mode:'help',title:'要不要找人看看？',content:'这条记录里有异常或需要关注的状态。可以自动带上前后显微图和今天的操作，发给同门或实验室群一起看看。'}
    }else if(form.operation==='传代'){
      prompt={mode:'growth',title:'这一代告一段落了',content:'传代是一个很自然的阶段节点。要不要把这一阶段整理成成长日记，留档或分享给别人？'}
    }else if(dayCount>=7&&!wx.getStorageSync(milestoneKey(this.data.cellId,'day7'))){
      wx.setStorageSync(milestoneKey(this.data.cellId,'day7'),true)
      prompt={mode:'growth',title:'已经积累 7 天记录',content:'这批细胞已经有一段完整的成长轨迹了。现在很适合生成成长日记，看看它一路是怎么长起来的。'}
    }else if(dayCount>=3&&!wx.getStorageSync(milestoneKey(this.data.cellId,'day3'))){
      wx.setStorageSync(milestoneKey(this.data.cellId,'day3'),true)
      prompt={mode:'growth',title:'已经有 3 天变化了',content:'你已经在 3 个不同日期记录过这批细胞。现在已经能看到变化，要不要生成第一张成长分享？'}
    }

    if(!prompt){this.leaveRecordPage();return}
    wx.showModal({
      title:prompt.title,content:prompt.content,confirmText:'去分享',cancelText:'先返回',
      success:res=>{
        if(res.confirm)wx.redirectTo({url:`/pages/share/share?cellId=${this.data.cellId}&mode=${prompt.mode}`})
        else this.leaveRecordPage()
      },
      fail:()=>this.leaveRecordPage()
    })
  },
  leaveRecordPage(){wx.navigateBack({delta:1,fail:()=>wx.redirectTo({url:`/pages/cell/cell?id=${this.data.cellId}`})})},
  save(){
    try{
      const form=clone(this.data.form)
      form.ai=null
      if(this.data.customConditionVisible&&!String(form.condition||'').trim()){wx.showToast({title:'请填写自定义培养条件',icon:'none'});return}
      storage.addObservation(this.data.cellId,form)
      wx.showToast({title:'今日状态已记录',icon:'success'})
      setTimeout(()=>this.finishAfterSave(form),320)
    }catch(err){wx.showToast({title:'保存失败',icon:'none'})}
  }
})
