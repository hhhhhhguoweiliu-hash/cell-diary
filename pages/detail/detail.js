const storage=require('../../utils/storage')
const fmt=require('../../utils/format')
const scoreText={good:'良好',watch:'观察',bad:'异常'}

function validNumber(value){
  if(value===null||value===undefined||String(value).trim()==='')return null
  const n=Number(value);return Number.isFinite(n)?n:null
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
  data:{id:'',record:null,cell:null,imageItems:[],aiObservations:[]},
  onLoad(options){this.setData({id:options.id||''});this.load()},
  load(){
    const r=storage.getRecord(this.data.id)
    if(!r){wx.showToast({title:'记录不存在',icon:'none'});return}
    const cell=storage.getCell(r.cellId)
    const imageItems=storage.normalizeImageMeta(r).map((item,index)=>Object.assign({},item,{index}))
    const aiObservations=buildAIObservations(r.ai)
    this.setData({record:Object.assign({},r,{tags:Array.isArray(r.tags)?r.tags:[],isKey:!!r.isKey,createdAtText:fmt.formatDateTime(r.createdAt),scoreText:scoreText[r.score]||'未评级'}),cell,imageItems,aiObservations})
  },
  previewImage(e){wx.previewImage({current:e.currentTarget.dataset.src,urls:this.data.imageItems.map(x=>x.src)})},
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
  toggleKey(){
    if(!this.data.record)return
    const next=!this.data.record.isKey
    storage.updateRecord(this.data.id,{isKey:next});this.load();wx.showToast({title:next?'已标为关键记录':'已取消关键标记',icon:'none'})
  },
  goCell(){if(this.data.cell)wx.redirectTo({url:`/pages/cell/cell?id=${this.data.cell.id}`})},
  remove(){
    wx.showModal({title:'删除这条记录？',content:'只删除本次观察，不会删除整个细胞档案。',confirmColor:'#B44A52',success:res=>{
      if(!res.confirm)return
      ;(this.data.record.images||[]).forEach(path=>{if(path.indexOf('wxfile://')===0)wx.removeSavedFile({filePath:path})})
      const cellId=this.data.record.cellId;storage.removeRecord(this.data.id);wx.redirectTo({url:`/pages/cell/cell?id=${cellId}`})
    }})
  }
})
