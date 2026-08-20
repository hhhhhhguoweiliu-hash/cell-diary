const storage=require('../../utils/storage')
const fmt=require('../../utils/format')
Page({
  data:{
    cellId:'',cell:null,
    conditions:['常氧','缺氧','处理组','对照组','其他'],
    morphologies:['正常','铺路石样','梭形','圆缩','极化明显','碎片增多','状态不均一','其他'],
    operations:['无操作','换液','传代','铺板','冻存','复苏','加药','转染','染色/成像','其他'],
    nextActions:['','换液','传代','加药','观察/拍照','其他'],
    form:{passage:'',condition:'',confluence:70,morphology:'',medium:'',operation:'无操作',score:'good',contamination:false,detachment:false,images:[],note:'',nextActionType:'',nextActionDate:''}
  },
  onLoad(options){
    const cell=storage.getCell(options.cellId||'')
    if(!cell){wx.showModal({title:'无法记录',content:'请先建立细胞档案。',showCancel:false,success:()=>wx.navigateBack()});return}
    this.setData({cellId:cell.id,cell,form:Object.assign({},this.data.form,{passage:cell.passage||'',condition:cell.condition||'',medium:cell.medium||'',nextActionType:cell.nextActionType||'',nextActionDate:cell.nextActionDate||''})})
  },
  onInput(e){this.setData({[`form.${e.currentTarget.dataset.key}`]:e.detail.value})},
  onSwitch(e){this.setData({[`form.${e.currentTarget.dataset.key}`]:e.detail.value})},
  onConditionChange(e){this.setData({'form.condition':this.data.conditions[e.detail.value]})},
  onMorphologyChange(e){this.setData({'form.morphology':this.data.morphologies[e.detail.value]})},
  onOperationChange(e){
    const op=this.data.operations[e.detail.value]; const patch={'form.operation':op}
    if(op==='传代' && this.data.form.passage!=='') patch['form.passage']=String(Number(this.data.form.passage)+1)
    this.setData(patch)
  },
  onNextActionChange(e){this.setData({'form.nextActionType':this.data.nextActions[e.detail.value]})},
  onDateChange(e){this.setData({'form.nextActionDate':e.detail.value})},
  onConfluenceChange(e){this.setData({'form.confluence':e.detail.value})},
  selectScore(e){this.setData({'form.score':e.currentTarget.dataset.value})},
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
  removeImage(e){const images=[...this.data.form.images];const removed=images.splice(e.currentTarget.dataset.index,1)[0];this.setData({'form.images':images});if(removed&&removed.indexOf('wxfile://')===0)wx.removeSavedFile({filePath:removed})},
  save(){
    try{
      const rec=storage.addObservation(this.data.cellId,this.data.form)
      wx.showToast({title:'记录完成',icon:'success'})
      setTimeout(()=>wx.redirectTo({url:`/pages/detail/detail?id=${rec.id}`}),350)
    }catch(err){wx.showToast({title:'保存失败',icon:'none'})}
  }
})
