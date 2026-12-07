const storage=require('../../utils/storage')
const cloudSync=require('../../utils/cloud-sync')
const fmt=require('../../utils/format')
const recordOperations=require('../../utils/record-operations')
const scoreText={good:'良好',watch:'观察',bad:'异常'}

function validNumber(value){
  if(value===null||value===undefined||String(value).trim()==='')return null
  const n=Number(value);return Number.isFinite(n)?n:null
}
function formatBytes(bytes){
  const n=Number(bytes||0);if(!n)return ''
  if(n<1024)return `${n} B`
  if(n<1024*1024)return `${(n/1024).toFixed(1)} KB`
  return `${(n/1024/1024).toFixed(1)} MB`
}
function pad2(value){return String(value).padStart(2,'0')}
function datePart(timestamp){const d=new Date(Number(timestamp)||Date.now());return `${d.getFullYear()}-${pad2(d.getMonth()+1)}-${pad2(d.getDate())}`}
function timePart(timestamp){const d=new Date(Number(timestamp)||Date.now());return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`}
function timestampFromParts(date,time){
  const dm=String(date||'').match(/^(\d{4})-(\d{2})-(\d{2})$/),tm=String(time||'').match(/^(\d{2}):(\d{2})$/)
  if(!dm||!tm)return NaN
  const y=Number(dm[1]),m=Number(dm[2]),day=Number(dm[3]),h=Number(tm[1]),minute=Number(tm[2])
  const d=new Date(y,m-1,day,h,minute,0,0)
  if(d.getFullYear()!==y||d.getMonth()!==m-1||d.getDate()!==day||d.getHours()!==h||d.getMinutes()!==minute)return NaN
  return d.getTime()
}
function flattenPrediction(prediction){
  prediction=prediction||{}
  if(!prediction.observation)return prediction
  const observation=prediction.observation||{}
  const confluence=observation.estimatedConfluence||{}
  const morphology=observation.morphology||{}
  const interpretation=prediction.interpretation||{}
  const value=validNumber(confluence.value)
  return {
    summary:Array.isArray(observation.visibleFacts)&&observation.visibleFacts.length?observation.visibleFacts.join('；'):'AI观察结果已保存',
    estimatedConfluence:value,
    morphology:morphology.description||'信息不足',
    distribution:observation.distribution||'',
    imageQuality:'',
    attentionPoints:Array.isArray(interpretation.needsReview)?interpretation.needsReview:[],
    uncertainty:prediction.limitation||'',
    confluenceRange:confluence.range||'',
    confluenceConfidence:confluence.confidence||'',
    morphologyConfidence:morphology.confidence||'',
    possibleTrend:interpretation.possibleTrend||'',
    suggestedNote:prediction.record&&prediction.record.suggestedNote||''
  }
}

function buildAIObservations(ai){
  if(!ai)return []
  let list=Array.isArray(ai.visionObservations)?ai.visionObservations.slice():[]
  if(!list.length&&ai.prediction){
    list=[{imageIndex:Number(ai.imageIndex||0),prediction:ai.prediction,provider:ai.provider||'',model:ai.model||'',feedback:ai.feedback||'',correctedFields:Array.isArray(ai.correctedFields)?ai.correctedFields:[],applied:!!ai.applied}]
  }
  return list.sort((a,b)=>Number(a.imageIndex)-Number(b.imageIndex)).map(item=>({
    imageIndex:Number(item.imageIndex||0),
    imageNumber:Number(item.imageIndex||0)+1,
    prediction:flattenPrediction(item.prediction||{}),
    provider:item.provider||ai.provider||'',
    model:item.model||ai.model||'',
    feedback:item.feedback||'',
    feedbackText:item.feedback==='accurate'?'👍 基本准确':(item.feedback==='inaccurate'?'✏️ 已修正':'未评价'),
    feedbackBad:item.feedback==='inaccurate',
    correctedFields:Array.isArray(item.correctedFields)?item.correctedFields:[],
    correctedText:(Array.isArray(item.correctedFields)?item.correctedFields:[]).map(x=>x==='confluence'?'汇合度':(x==='morphology'?'形态':x)).join('、'),
    correction:item.correction||null,
    applied:!!item.applied
  }))
}

Page({
  data:{id:'',record:null,cell:null,imageItems:[],aiObservations:[],cloudImageBusy:-1,timeEditOpen:false,recordDate:'',recordTime:'',maxRecordDate:''},
  onLoad(options){this.setData({id:options.id||''});this.load()},
  onShow(){if(this.data.id)this.load()},
  editRecord(){wx.navigateTo({url:`/pages/add/add?recordId=${encodeURIComponent(this.data.id)}`})},
  load(){
    const r=storage.getRecord(this.data.id)
    if(!r){wx.showToast({title:'记录不存在',icon:'none'});return}
    const cell=storage.getCell(r.cellId)
    const imageItems=storage.normalizeImageMeta(r).map((item,index)=>{
      const variantText=item.cloudVariant==='direct'?'当前版本':(item.cloudVariant==='compressed'?'压缩图':'图片')
      return Object.assign({},item,{index,cloudUploaded:!!item.cloudFileID,cloudSizeText:formatBytes(item.cloudSize),cloudStatusText:item.cloudFileID?`已上传${variantText}${item.cloudSize?` · ${formatBytes(item.cloudSize)}`:''}`:'仅保存在本机'})
    })
    const aiObservations=buildAIObservations(r.ai)
    const plating=recordOperations.normalizePlating(r)
    const tiffFiles=storage.normalizeTiffFiles(r.tiffFiles).map(item=>Object.assign({},item,{sizeText:formatBytes(item.size)}))
    const hasPlatingDetails=!!(plating.plateId||plating.plateFormat||plating.wells.length||plating.seedingDensity||plating.volume)
    this.setData({record:Object.assign({},r,{tags:Array.isArray(r.tags)?r.tags:[],isKey:!!r.isKey,createdAtText:fmt.formatDateTime(r.createdAt),enteredAtText:r.enteredAt?fmt.formatDateTime(r.enteredAt):'',editedAtText:r.editedAt?fmt.formatDateTime(r.editedAt):'',scoreText:scoreText[r.score]||'未评级',operationText:recordOperations.operationText(r),plating:Object.assign({},plating,{formatText:recordOperations.effectivePlateFormat(plating),wellsText:plating.wells.join('、')}),hasPlatingDetails,tiffFiles}),cell,imageItems,aiObservations,recordDate:datePart(r.createdAt),recordTime:timePart(r.createdAt),maxRecordDate:datePart(Date.now())})
  },
  toggleRecordTimeEdit(){
    if(!this.data.record)return
    const open=!this.data.timeEditOpen
    this.setData({timeEditOpen:open,recordDate:datePart(this.data.record.createdAt),recordTime:timePart(this.data.record.createdAt),maxRecordDate:datePart(Date.now())})
  },
  onRecordDateChange(e){this.setData({recordDate:e.detail.value})},
  onRecordTimeChange(e){this.setData({recordTime:e.detail.value})},
  saveRecordTime(){
    const timestamp=timestampFromParts(this.data.recordDate,this.data.recordTime)
    if(!Number.isFinite(timestamp)){wx.showToast({title:'请选择有效时间',icon:'none'});return}
    try{
      storage.updateRecordTime(this.data.id,timestamp)
      this.setData({timeEditOpen:false})
      this.load()
      wx.showToast({title:'记录时间已更新',icon:'success'})
    }catch(err){
      const message=String(err&&err.message||'')
      wx.showToast({title:message==='RECORD_TIME_IN_FUTURE'?'记录时间不能在未来':'修改时间失败',icon:'none'})
    }
  },
  previewImage(e){wx.previewImage({showmenu:false,current:e.currentTarget.dataset.src,urls:this.data.imageItems.map(x=>x.src)})},
  toggleFavorite(e){
    const index=Number(e.currentTarget.dataset.index),item=this.data.imageItems[index]
    if(!item)return
    storage.updateImageMeta(this.data.id,index,{favorite:!item.favorite});this.load()
    wx.showToast({title:item.favorite?'已取消收藏':'已收藏图片',icon:'none'})
  },
  editImageNote(e){
    const index=Number(e.currentTarget.dataset.index),item=this.data.imageItems[index]
    if(!item)return
    wx.showModal({title:'图片备注',editable:true,content:item.note||'',placeholderText:'例如：缺氧 24 h 后、边缘脱落明显',confirmText:'保存',success:res=>{
      if(!res.confirm)return
      storage.updateImageMeta(this.data.id,index,{note:res.content||''});this.load();wx.showToast({title:'图片备注已保存',icon:'none'})
    }})
  },
  uploadImageCloud(e){
    const index=Number(e.currentTarget.dataset.index),item=this.data.imageItems[index]
    if(!item||this.data.cloudImageBusy>=0)return
    wx.showActionSheet({
      itemList:['压缩后上传（省云空间）','直接上传当前图片'],
      success:res=>{
        const variant=res.tapIndex===1?'direct':'compressed'
        const label=variant==='direct'?'当前图片':'压缩图'
        wx.showModal({
          title:item.cloudUploaded?`重新上传${label}？`:`上传${label}到云端？`,
          content:variant==='direct'?'不会再次压缩，会直接上传这条记录里当前保存的图片。如果选图时选择了原图，这里上传的就是原图；如果当时选择了压缩图，则保持压缩图。':'会从当前保存的图片临时生成约 80% 质量的压缩图再上传；本机图片不会被替换，适合网页查看并节省云端空间。',
          confirmText:'确认上传',
          success:confirm=>{if(confirm.confirm)this.performCloudUpload(index,item,variant)}
        })
      }
    })
  },
  async performCloudUpload(index,item,variant){
    this.setData({cloudImageBusy:index});wx.showLoading({title:variant==='direct'?'正在上传':'正在压缩',mask:true})
    try{
      await cloudSync.seed(this.data.cell?[this.data.cell]:[],this.data.record?[this.data.record]:[])
      await cloudSync.flush()
      const meta=await cloudSync.uploadRecordImage({recordId:this.data.id,index,filePath:item.src,variant})
      storage.updateImageMeta(this.data.id,index,{cloudFileID:meta.cloudFileID,cloudSize:meta.cloudSize,cloudUploadedAt:meta.cloudUploadedAt,cloudVariant:meta.cloudVariant||variant})
      this.load();wx.showToast({title:variant==='direct'?'图片已上传':'压缩图已上传',icon:'success'})
    }catch(err){
      console.warn('Cloud image upload failed:',err)
      const message=String(err&&err.message||'CLOUD_IMAGE_UPLOAD_FAILED')
      wx.showModal({title:'上传失败',content:message==='IMAGE_COMPRESSION_UNAVAILABLE'?'当前微信版本不支持图片压缩，请升级微信后重试，或选择直接上传当前图片。':message,showCancel:false})
    }finally{wx.hideLoading();this.setData({cloudImageBusy:-1})}
  },
  removeImageCloud(e){
    const index=Number(e.currentTarget.dataset.index),item=this.data.imageItems[index]
    if(!item||!item.cloudUploaded||this.data.cloudImageBusy>=0)return
    wx.showModal({title:'移除云端副本？',content:'只删除云端副本并释放云空间，本机图片不会删除。电脑网页版将不再显示这张图片。',confirmColor:'#B44A52',success:async res=>{
      if(!res.confirm)return
      this.setData({cloudImageBusy:index});wx.showLoading({title:'正在移除',mask:true})
      try{
        await cloudSync.removeCloudImage({recordId:this.data.id,index})
        storage.updateImageMeta(this.data.id,index,{cloudFileID:'',cloudSize:0,cloudUploadedAt:0,cloudVariant:''})
        this.load();wx.showToast({title:'云端副本已移除',icon:'none'})
      }catch(err){wx.showModal({title:'移除失败',content:String(err&&err.message||'CLOUD_IMAGE_REMOVE_FAILED'),showCancel:false})}
      finally{wx.hideLoading();this.setData({cloudImageBusy:-1})}
    }})
  },
  toggleKey(){
    if(!this.data.record)return
    const next=!this.data.record.isKey
    storage.updateRecord(this.data.id,{isKey:next});this.load();wx.showToast({title:next?'已标为关键记录':'已取消关键标记',icon:'none'})
  },
  goCell(){if(this.data.cell)wx.redirectTo({url:`/pages/cell/cell?id=${this.data.cell.id}`})},
  remove(){
    wx.showModal({title:'删除这条记录？',content:'只删除本次观察，不会删除整个细胞档案。已上传云端的图片建议先手动移除云端副本。',confirmColor:'#B44A52',success:res=>{
      if(!res.confirm)return
      ;(this.data.record.images||[]).forEach(path=>{if(path.indexOf('wxfile://')===0)wx.removeSavedFile({filePath:path})})
      ;(this.data.record.tiffFiles||[]).forEach(item=>{const path=item&&item.originalPath||'';if(path.indexOf('wxfile://')===0)wx.removeSavedFile({filePath:path})})
      const cellId=this.data.record.cellId;storage.removeRecord(this.data.id);wx.redirectTo({url:`/pages/cell/cell?id=${cellId}`})
    }})
  }
})
