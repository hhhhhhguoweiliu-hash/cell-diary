const storage=require('../../utils/storage')
const fmt=require('../../utils/format')
const recordOperations=require('../../utils/record-operations')
const tiff=require('../../utils/tiff')
const reminders=require('../../utils/reminders')
const DESKTOP_IMPORT_PENDING_KEY='cell_diary_desktop_import_pending_v1'

// Mini-program release policy: AI is intentionally disabled here.
// Existing AI utilities/cloud functions remain in the repository for future Web/App use.
const scoreText={good:'良好',watch:'观察',bad:'异常'}
const operationLabels=['无操作','换液','传代','铺板','冻存','复苏','加药','转染','染色/成像','其他']
const plateFormats=['6孔板','12孔板','24孔板','48孔板','96孔板','其他']

function clone(value){return value?JSON.parse(JSON.stringify(value)):value}
function numberOr(value,fallback){const n=Number(value);return Number.isFinite(n)?n:fallback}
function uniqueRecordDays(records){return new Set((records||[]).map(r=>fmt.formatDate(r.createdAt))).size}
function milestoneKey(cellId,type){return `cell_diary_share_prompt_v1_${cellId}_${type}`}
function buildOperationOptions(selected){const set=new Set(selected||[]);return operationLabels.map(label=>({label,selected:set.has(label)}))}
function wellSelectionText(wells){return wells&&wells.length?`已选 ${wells.length} 个：${wells.join('、')}`:'尚未选择孔位'}
function pad2(value){return String(value).padStart(2,'0')}
function inputDate(timestamp){const d=new Date(timestamp);return `${d.getFullYear()}-${pad2(d.getMonth()+1)}-${pad2(d.getDate())}`}
function inputTime(timestamp){const d=new Date(timestamp);return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`}
function observationTime(date,time){
  const dateMatch=String(date||'').match(/^(\d{4})-(\d{2})-(\d{2})$/)
  const timeMatch=String(time||'').match(/^(\d{2}):(\d{2})$/)
  if(!dateMatch||!timeMatch)return NaN
  const d=new Date(Number(dateMatch[1]),Number(dateMatch[2])-1,Number(dateMatch[3]),Number(timeMatch[1]),Number(timeMatch[2]),0,0)
  return d.getTime()
}
function buildWellGrid(format,selected){
  const set=new Set(selected||[]),rows=[]
  recordOperations.buildWellLabels(format).forEach(label=>{
    const rowLabel=label.charAt(0)
    let row=rows.find(x=>x.label===rowLabel)
    if(!row){row={label:rowLabel,wells:[]};rows.push(row)}
    row.wells.push({label,selected:set.has(label)})
  })
  return rows
}

Page({
  data:{
    cellId:'',cell:null,editingId:'',saving:false,latestRecord:null,customConditionVisible:false,passageAutoIncremented:false,today:'',tiffBusy:false,tiffCanvasWidth:1,tiffCanvasHeight:1,reminderBusy:false,reminderTouched:false,
    conditions:['常氧','缺氧','低血清','无血清','其他'],
    groupPresets:['正常对照','阴性对照','阳性对照','处理组'],
    morphologies:['正常','铺路石样','梭形','圆缩','极化明显','碎片增多','状态不均一','其他'],
    operationOptions:buildOperationOptions(['无操作']),operationSummary:'无操作',platingVisible:false,
    plateFormats,customPlateFormatVisible:false,wellGrid:[],selectedWellText:'尚未选择孔位',
    nextActions:['','换液','传代','加药','观察/拍照','其他'],
    quickNextActions:['换液','传代','加药','观察/拍照'],
    quickDays:[{label:'明天',days:1},{label:'2天后',days:2},{label:'3天后',days:3},{label:'1周后',days:7}],
    recordTags:[{label:'处理前',selected:false},{label:'处理后',selected:false},{label:'对照',selected:false},{label:'复测',selected:false},{label:'关键节点',selected:false}],
    form:{recordDate:'',recordTime:'',passage:'',condition:'',experimentGroup:'',tags:[],isKey:false,confluence:70,morphology:'',medium:'',operation:'无操作',operations:['无操作'],plating:{plateId:'',plateFormat:'',customPlateFormat:'',wells:[],seedingDensity:'',volume:''},score:'good',contamination:false,detachment:false,images:[],tiffFiles:[],note:'',ai:null,nextActionType:'',nextActionDate:'',reminderEnabled:false,reminderTime:'09:00',reminderTemplateId:'',reminderConfigVersion:0}
  },
  onLoad(options){
    if(options.recordId){this.loadEditRecord(options.recordId);return}
    const cell=storage.getCell(options.cellId||'')
    if(!cell){wx.showModal({title:'无法记录',content:'请先建立细胞档案。',showCancel:false,success:()=>wx.navigateBack()});return}
    const latest=storage.getRecords(cell.id).sort((a,b)=>b.createdAt-a.createdAt)[0]||null
    const latestRecord=latest?Object.assign({},latest,{dateText:fmt.formatDateTime(latest.createdAt),scoreText:scoreText[latest.score]||'未评级'}):null
    const inheritedCondition=(latest&&latest.condition)||cell.condition||''
    const customConditionVisible=inheritedCondition==='其他'||(inheritedCondition&&!this.data.conditions.includes(inheritedCondition))
    const inheritedPlateFormat=plateFormats.includes(cell.vessel)?cell.vessel:''
    const now=Date.now()
    const inherited={
      recordDate:inputDate(now),recordTime:inputTime(now),
      passage:(latest&&latest.passage)||cell.passage||'',
      condition:inheritedCondition==='其他'?'':inheritedCondition,
      experimentGroup:(latest&&latest.experimentGroup)||cell.experimentGroup||'',
      confluence:latest?numberOr(latest.confluence,70):70,
      morphology:(latest&&latest.morphology)||'',
      medium:(latest&&latest.medium)||cell.medium||'',
      score:(latest&&latest.score)||'good',
      nextActionType:cell.nextActionType||'',
      nextActionDate:cell.nextActionDate||'',
      operations:['无操作'],operation:'无操作',
      plating:{plateId:'',plateFormat:inheritedPlateFormat,customPlateFormat:'',wells:[],seedingDensity:'',volume:''}
    }
    this.setData({cellId:cell.id,cell,latestRecord,today:inputDate(now),customConditionVisible,customPlateFormatVisible:inheritedPlateFormat==='其他',wellGrid:buildWellGrid(inheritedPlateFormat,[]),form:Object.assign({},this.data.form,inherited)})
  },
  loadEditRecord(recordId){
    const record=storage.getRecord(recordId),cell=record&&storage.getCell(record.cellId)
    if(!record||!cell){wx.showModal({title:'无法编辑',content:'这条记录已不存在，请返回后刷新。',showCancel:false,success:()=>wx.navigateBack()});return}
    this.editSnapshot=JSON.stringify(record)
    this.originalRecord=clone(record)
    const operations=recordOperations.normalizeOperations(record),plating=recordOperations.normalizePlating(record)
    const tags=[...new Set(this.data.recordTags.map(x=>x.label).concat(record.tags||[]))]
    this.setData({editingId:record.id,cellId:record.cellId,cell,latestRecord:null,today:inputDate(Date.now()),
      customConditionVisible:!!record.condition&&!this.data.conditions.includes(record.condition),
      customPlateFormatVisible:plating.plateFormat==='其他',wellGrid:buildWellGrid(plating.plateFormat,plating.wells),selectedWellText:wellSelectionText(plating.wells),
      operationOptions:buildOperationOptions(operations),operationSummary:operations.join(' → '),platingVisible:operations.includes('铺板'),
      recordTags:tags.map(label=>({label,selected:(record.tags||[]).includes(label)})),
      form:Object.assign({},this.data.form,clone(record),{recordDate:inputDate(record.createdAt),recordTime:inputTime(record.createdAt),operations,plating,reminderEnabled:false})})
    if(wx.setNavigationBarTitle)wx.setNavigationBarTitle({title:'补充 / 修改记录'})
  },
  onShow(){this.consumeDesktopImportPending()},
  consumeDesktopImportPending(){
    if(this.data.editingId)return
    let pending=null
    try{pending=wx.getStorageSync(DESKTOP_IMPORT_PENDING_KEY)}catch(err){}
    if(!pending||!Array.isArray(pending.items))return
    try{wx.removeStorageSync(DESKTOP_IMPORT_PENDING_KEY)}catch(err){}
    if(Date.now()-Number(pending.createdAt||0)>10*60*1000)return
    this.applyDesktopBridgeItems(pending.items)
  },
  applyDesktopBridgeItems(items){
    const images=[...this.data.form.images],tiffFiles=[...(this.data.form.tiffFiles||[])]
    for(const item of (items||[])){
      if(images.length>=4)break
      if(!item||!item.previewPath)continue
      images.push(item.previewPath)
      if(item.isTiff){
        tiffFiles.push({
          id:`tiff_web_${Date.now()}_${Math.random().toString(36).slice(2,7)}`,
          name:item.name||'microscopy.tiff',size:Number(item.size||0),originalPath:'',previewPath:item.previewPath,
          width:Number(item.width||0),height:Number(item.height||0),pageCount:Number(item.pageCount||1),
          bitsPerSample:item.bitsPerSample||'未知',compression:Number(item.compression||0),
          compressionText:item.compressionText||'未知',samplesPerPixel:Number(item.samplesPerPixel||1),
          desktopOriginal:true,originalLocation:'computer',source:'embedded-web-import'
        })
      }
    }
    this.setData({'form.images':images.slice(0,4),'form.tiffFiles':tiffFiles})
    if(items&&items.length)wx.showToast({title:'图片已添加',icon:'success'})
  },
  onInput(e){
    const key=e.currentTarget.dataset.key,patch={[`form.${key}`]:e.detail.value}
    if(key==='passage')patch.passageAutoIncremented=false
    this.setData(patch)
  },
  onSwitch(e){this.setData({[`form.${e.currentTarget.dataset.key}`]:e.detail.value})},
  onRecordDateChange(e){this.setData({'form.recordDate':e.detail.value})},
  onRecordTimeChange(e){this.setData({'form.recordTime':e.detail.value})},
  setRecordTimeNow(){const now=Date.now();this.setData({today:inputDate(now),'form.recordDate':inputDate(now),'form.recordTime':inputTime(now)});wx.showToast({title:'已设为现在',icon:'none'})},
  onCustomConditionInput(e){this.setData({'form.condition':e.detail.value})},
  onConditionChange(e){
    const selected=this.data.conditions[e.detail.value]
    if(selected==='其他')this.setData({customConditionVisible:true,'form.condition':''})
    else this.setData({customConditionVisible:false,'form.condition':selected})
  },
  onMorphologyChange(e){this.setData({'form.morphology':this.data.morphologies[e.detail.value]})},
  selectGroupPreset(e){this.setData({'form.experimentGroup':e.currentTarget.dataset.value||''})},
  setOperation(op){
    const current=recordOperations.normalizeOperations({operations:this.data.form.operations})
    const hadPassage=current.includes('传代')
    let next
    if(op===recordOperations.NO_OPERATION)next=[recordOperations.NO_OPERATION]
    else{
      next=current.filter(x=>x!==recordOperations.NO_OPERATION)
      next=next.includes(op)?next.filter(x=>x!==op):next.concat(op)
      if(!next.length)next=[recordOperations.NO_OPERATION]
    }
    const hasPassage=next.includes('传代'),currentPassage=String(this.data.form.passage||'')
    const patch={
      'form.operations':next,'form.operation':next[0],operationOptions:buildOperationOptions(next),
      operationSummary:next.join(' → '),platingVisible:next.includes('铺板')
    }
    if(!this.data.editingId&&hasPassage&&!hadPassage&&currentPassage!==''&&Number.isFinite(Number(currentPassage))){
      patch['form.passage']=String(Number(currentPassage)+1);patch.passageAutoIncremented=true
    }else if(hadPassage&&!hasPassage&&this.data.passageAutoIncremented&&currentPassage!==''&&Number.isFinite(Number(currentPassage))){
      patch['form.passage']=String(Math.max(0,Number(currentPassage)-1));patch.passageAutoIncremented=false
    }
    this.setData(patch)
  },
  selectOperation(e){this.setOperation(e.currentTarget.dataset.value)},
  onPlateFormatChange(e){
    const plateFormat=this.data.plateFormats[e.detail.value],customPlateFormatVisible=plateFormat==='其他'
    this.setData({
      customPlateFormatVisible,wellGrid:buildWellGrid(plateFormat,[]),selectedWellText:'尚未选择孔位',
      'form.plating.plateFormat':plateFormat,'form.plating.customPlateFormat':customPlateFormatVisible?this.data.form.plating.customPlateFormat:'','form.plating.wells':[]
    })
  },
  toggleWell(e){
    const label=e.currentTarget.dataset.well,current=Array.isArray(this.data.form.plating.wells)?this.data.form.plating.wells:[]
    const wells=current.includes(label)?current.filter(x=>x!==label):current.concat(label)
    this.setData({'form.plating.wells':wells,wellGrid:buildWellGrid(this.data.form.plating.plateFormat,wells),selectedWellText:wellSelectionText(wells)})
  },
  selectAllWells(){
    const wells=recordOperations.buildWellLabels(this.data.form.plating.plateFormat)
    this.setData({'form.plating.wells':wells,wellGrid:buildWellGrid(this.data.form.plating.plateFormat,wells),selectedWellText:wellSelectionText(wells)})
  },
  clearWells(){this.setData({'form.plating.wells':[],wellGrid:buildWellGrid(this.data.form.plating.plateFormat,[]),selectedWellText:'尚未选择孔位'})},
  toggleTag(e){
    const index=Number(e.currentTarget.dataset.index)
    const options=this.data.recordTags.map((item,i)=>i===index?Object.assign({},item,{selected:!item.selected}):item)
    this.setData({recordTags:options,'form.tags':options.filter(x=>x.selected).map(x=>x.label)})
  },
  onNextActionChange(e){this.setData({'form.nextActionType':this.data.nextActions[e.detail.value]})},
  selectNextAction(e){this.setData({'form.nextActionType':e.currentTarget.dataset.value})},
  onDateChange(e){this.setData({'form.nextActionDate':e.detail.value})},
  setQuickDate(e){const d=new Date();d.setDate(d.getDate()+Number(e.currentTarget.dataset.days||0));this.setData({'form.nextActionDate':fmt.formatDate(d)})},
  clearReminder(){this.setData({'form.nextActionType':'','form.nextActionDate':'','form.reminderEnabled':false,reminderTouched:true});wx.showToast({title:'已取消下一次提醒',icon:'none'})},
  onReminderTimeChange(e){this.setData({'form.reminderTime':e.detail.value||'09:00',reminderTouched:true})},
  enableReminderByTap(){
    if(this.data.reminderBusy||this.data.form.reminderEnabled)return
    if(!this.data.form.nextActionType||!this.data.form.nextActionDate){wx.showToast({title:'请先选择下一步和日期',icon:'none'});return}
    this.setData({reminderBusy:true})
    reminders.requestSubscription().then(granted=>{
      if(!granted.accepted){
        this.setData({'form.reminderEnabled':false,reminderTouched:true})
        wx.showToast({title:'未获得微信提醒授权',icon:'none'});return
      }
      this.setData({'form.reminderEnabled':true,'form.reminderTemplateId':granted.templateId,'form.reminderConfigVersion':granted.configVersion||1,reminderTouched:true})
      wx.showToast({title:'已开启微信提醒',icon:'success'})
    }).catch(err=>{
      this.setData({'form.reminderEnabled':false,reminderTouched:true})
      wx.showModal({title:'暂时无法开启提醒',content:reminders.friendlyError(err),showCancel:false})
    }).finally(()=>this.setData({reminderBusy:false}))
  },
  disableReminderByTap(){this.setData({'form.reminderEnabled':false,reminderTouched:true});wx.showToast({title:'已关闭微信提醒',icon:'none'})},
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
      'form.passage':r.passage||this.data.form.passage,
      passageAutoIncremented:false
    })
    wx.showToast({title:'已沿用上次记录',icon:'none'})
  },
  isDesktopClient(){
    try{
      const info=typeof wx.getDeviceInfo==='function'?wx.getDeviceInfo():(typeof wx.getSystemInfoSync==='function'?wx.getSystemInfoSync():{})
      const platform=String(info&&info.platform||'').toLowerCase()
      return platform==='windows'||platform==='mac'||platform==='devtools'
    }catch(err){return false}
  },
  chooseImage(){
    const remain=4-this.data.form.images.length
    if(remain<=0)return
    this.chooseCameraAlbum()
  },
  chooseCameraAlbum(){
    const remain=4-this.data.form.images.length
    if(remain<=0)return
    wx.chooseMedia({count:remain,mediaType:['image'],sourceType:['album','camera'],sizeType:['original','compressed'],success:async res=>{
      const current=[...this.data.form.images]
      for(const file of res.tempFiles){try{current.push(await this.saveFile(file.tempFilePath))}catch(err){current.push(file.tempFilePath)}}
      this.setData({'form.images':current.slice(0,4)})
    }})
  },
  openDesktopImportBridge(remain){
    const count=Math.max(1,Math.min(4,Number(remain||1)))
    wx.navigateTo({url:`/pages/microscopy-import/microscopy-import?max=${count}`})
  },
  async handlePickedImageFiles(res){
    const selected=(res.tempFiles||[]).filter(file=>/\.(jpe?g|png|gif|webp|bmp|svg|ico|tiff?)$/i.test(String(file.name||file.path||file.tempFilePath||'')))
    if(!selected.length){wx.showModal({title:'未找到支持的图片',content:'请选择常见图片文件（JPG/JPEG/PNG/GIF/WEBP/BMP/SVG/ICO/TIF/TIFF）。',showCancel:false});return}
    const images=[...this.data.form.images],tiffFiles=[...(this.data.form.tiffFiles||[])],failures=[]
    this.setData({tiffBusy:true});wx.showLoading({title:'导入图片',mask:true})
    try{
      for(const file of selected){
        if(images.length>=4)break
        const sourcePath=file.path||file.tempFilePath
        const name=file.name||sourcePath||`microscopy_${Date.now()}`
        if(!tiff.isTiffName(name)){
          try{images.push(await this.saveFile(sourcePath))}catch(err){failures.push(`${name}：图片保存失败`)}
          continue
        }
        let originalPath='',previewPath=''
        try{
          const decoded=await tiff.decodeFile(sourcePath,file.size)
          this.setData({tiffCanvasWidth:decoded.previewWidth,tiffCanvasHeight:decoded.previewHeight})
          await new Promise(resolve=>typeof wx.nextTick==='function'?wx.nextTick(resolve):setTimeout(resolve,30))
          const tempPreview=await tiff.renderPreview('tiffPreviewCanvas',decoded)
          originalPath=await this.saveFile(sourcePath)
          previewPath=await this.saveFile(tempPreview)
          tiffFiles.push({
            id:`tiff_${Date.now()}_${Math.random().toString(36).slice(2,7)}`,name,size:Number(file.size||0),originalPath,previewPath,
            width:decoded.width,height:decoded.height,pageCount:decoded.pageCount,bitsPerSample:decoded.bitsPerSample,
            compression:decoded.compression,compressionText:decoded.compressionText,samplesPerPixel:decoded.samplesPerPixel
          })
          images.push(previewPath)
        }catch(err){
          this.removeSavedFile(originalPath);this.removeSavedFile(previewPath)
          failures.push(`${name}：${tiff.friendlyError(err)}`)
        }
      }
      this.setData({'form.images':images.slice(0,4),'form.tiffFiles':tiffFiles})
    }finally{
      wx.hideLoading();this.setData({tiffBusy:false,tiffCanvasWidth:1,tiffCanvasHeight:1})
    }
    if(failures.length)wx.showModal({title:'部分图片未导入',content:failures.slice(0,2).join('\n'),showCancel:false})
    else wx.showToast({title:'图片已添加',icon:'success'})
  },
  removeSavedFile(filePath){if(filePath&&String(filePath).indexOf('wxfile://')===0)wx.removeSavedFile({filePath,fail:()=>{}})},
  saveFile(tempFilePath){return new Promise((resolve,reject)=>wx.saveFile({tempFilePath,success:r=>resolve(r.savedFilePath),fail:reject}))},
  previewImage(e){wx.previewImage({current:e.currentTarget.dataset.src,urls:this.data.form.images})},
  removeImage(e){
    if(this.data.editingId)return
    const index=Number(e.currentTarget.dataset.index),images=[...this.data.form.images],removed=images.splice(index,1)[0]
    const tiffFiles=[...(this.data.form.tiffFiles||[])],source=tiffFiles.find(item=>item.previewPath===removed)||null
    const nextTiffs=source?tiffFiles.filter(item=>item.id!==source.id):tiffFiles
    this.setData({'form.images':images,'form.tiffFiles':nextTiffs})
    this.removeSavedFile(removed)
    if(source)this.removeSavedFile(source.originalPath)
  },
  finishAfterSave(form){
    if(this.data.editingId){this.leaveRecordPage();return}
    const records=storage.getRecords(this.data.cellId).sort((a,b)=>a.createdAt-b.createdAt)
    const dayCount=uniqueRecordDays(records)
    let prompt=null
    if(form.score==='bad'||form.contamination||form.detachment){
      prompt={mode:'help',title:'要不要找人看看？',content:'这条记录里有异常或需要关注的状态。可以自动带上前后显微图和这次的操作，发给同门或实验室群一起看看。'}
    }else if(recordOperations.hasOperation(form,'传代')){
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
  async save(){
    if(this.data.saving||this.saved)return
    this.setData({saving:true})
    try{
      const form=clone(this.data.form)
      const unchangedTime=this.originalRecord&&form.recordDate===inputDate(this.originalRecord.createdAt)&&form.recordTime===inputTime(this.originalRecord.createdAt)
      const recordedAt=unchangedTime?this.originalRecord.createdAt:observationTime(form.recordDate,form.recordTime)
      if(!Number.isFinite(recordedAt)){wx.showToast({title:'请选择有效记录时间',icon:'none'});return}
      if(recordedAt>Date.now()){wx.showToast({title:'记录时间不能晚于现在',icon:'none'});return}
      form.recordedAt=recordedAt
      form.ai=null
      form.operations=recordOperations.normalizeOperations(form)
      form.operation=form.operations[0]
      if(this.data.customConditionVisible&&!String(form.condition||'').trim()){wx.showToast({title:'请填写自定义培养条件',icon:'none'});return}
      if(recordOperations.hasOperation(form,'铺板')&&!String(form.plating&&form.plating.plateFormat||'').trim()){wx.showToast({title:'请选择孔板规格',icon:'none'});return}
      if(recordOperations.hasOperation(form,'铺板')&&form.plating.plateFormat==='其他'&&!String(form.plating.customPlateFormat||'').trim()){wx.showToast({title:'请填写孔板规格',icon:'none'});return}
      if(form.reminderEnabled){
        const scheduledAt=reminders.combineLocal(form.nextActionDate,form.reminderTime)
        if(!Number.isFinite(scheduledAt)||scheduledAt<=Date.now()){wx.showToast({title:'提醒时间需要晚于现在',icon:'none'});return}
      }
      const record=this.data.editingId?storage.editObservation(this.data.editingId,form,this.editSnapshot):storage.addObservation(this.data.cellId,form)
      this.saved=true
      if(this.data.editingId){this.editSnapshot=JSON.stringify(record);this.originalRecord=clone(record)}
      if(this.data.reminderTouched){
        try{
          if(form.reminderEnabled)await reminders.upsert({cell:this.data.cell,record,actionType:form.nextActionType,date:form.nextActionDate,time:form.reminderTime,templateId:form.reminderTemplateId,configVersion:form.reminderConfigVersion})
          else await reminders.cancelByCell(this.data.cellId)
        }catch(err){
          console.warn('Reminder sync failed:',err&&err.message)
          const title=form.reminderEnabled?'记录已保存，但提醒未创建':'记录已保存，但提醒状态未同步'
          wx.showModal({title,content:reminders.friendlyError(err),showCancel:false,success:()=>this.finishAfterSave(form),fail:()=>this.finishAfterSave(form)})
          return
        }
      }
      wx.showToast({title:this.data.editingId?'修改已保存':'记录已保存',icon:'success'})
      setTimeout(()=>this.finishAfterSave(form),320)
    }catch(err){
      const message=String(err&&err.message||'')
      if(message==='RECORD_EDIT_CONFLICT')wx.showModal({title:'记录已有更新',content:'本页未覆盖新内容。请先复制你补充的文字，返回详情后重新编辑。',showCancel:false})
      else wx.showToast({title:message==='RECORD_TIME_IN_FUTURE'?'记录时间不能晚于现在':message==='RECORD_NOT_FOUND'?'记录已被删除':'保存失败',icon:'none'})
    }finally{this.setData({saving:false})}
  }
})
