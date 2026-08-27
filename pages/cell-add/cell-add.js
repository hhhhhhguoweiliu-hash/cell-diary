const storage=require('../../utils/storage')
const fmt=require('../../utils/format')
const templateStore=require('../../utils/templates')

function safeDecode(value){
  try{return decodeURIComponent(String(value||''))}catch(err){return String(value||'')}
}

Page({
  data:{
    vessels:['6孔板','12孔板','24孔板','48孔板','96孔板','T25培养瓶','T75培养瓶','培养皿','共聚焦皿','其他'],
    conditions:['常氧','缺氧','低血清','无血清','其他'],
    groupPresets:['正常对照','阴性对照','阳性对照','处理组'],
    actions:['','换液','传代','加药','观察/拍照','其他'],
    templates:[],saveAsTemplate:false,activeTemplateId:'',customConditionVisible:false,fromShare:false,
    form:{name:'',alias:'',passage:'',vessel:'',condition:'',medium:'',experimentGroup:'',startedAt:fmt.formatDate(),nextActionType:'',nextActionDate:'',note:''}
  },
  onLoad(options){
    const prefillName=safeDecode(options&&options.prefillName)
    if(prefillName)this.setData({fromShare:options&&options.fromShare==='1','form.name':prefillName})
  },
  onShow(){this.setData({templates:templateStore.getTemplates()})},
  applyTemplate(e){
    const tpl=this.data.templates.find(x=>x.id===e.currentTarget.dataset.id);if(!tpl)return
    const condition=tpl.condition||''
    const customConditionVisible=condition==='其他'||(condition&&!this.data.conditions.includes(condition))
    this.setData({
      activeTemplateId:tpl.id,
      customConditionVisible,
      form:Object.assign({},this.data.form,{name:tpl.name||this.data.form.name||'',vessel:tpl.vessel||'',condition:condition==='其他'?'':condition,medium:tpl.medium||'',note:tpl.note||this.data.form.note})
    })
  },
  onInput(e){this.setData({[`form.${e.currentTarget.dataset.key}`]:e.detail.value,activeTemplateId:''})},
  selectGroupPreset(e){this.setData({'form.experimentGroup':e.currentTarget.dataset.value||'',activeTemplateId:''})},
  onCustomConditionInput(e){this.setData({'form.condition':e.detail.value,activeTemplateId:''})},
  onVesselChange(e){this.setData({'form.vessel':this.data.vessels[e.detail.value],activeTemplateId:''})},
  onConditionChange(e){
    const selected=this.data.conditions[e.detail.value]
    if(selected==='其他')this.setData({customConditionVisible:true,'form.condition':'',activeTemplateId:''})
    else this.setData({customConditionVisible:false,'form.condition':selected,activeTemplateId:''})
  },
  onActionChange(e){this.setData({'form.nextActionType':this.data.actions[e.detail.value]})},
  onDateChange(e){this.setData({[`form.${e.currentTarget.dataset.key}`]:e.detail.value})},
  onSaveTemplateChange(e){this.setData({saveAsTemplate:e.detail.value})},
  save(){
    const f=Object.assign({},this.data.form,{acquisitionSource:this.data.fromShare?'shared_diary':''})
    if(!f.name.trim()){wx.showToast({title:'请填写细胞名称',icon:'none'});return}
    if(this.data.customConditionVisible&&!String(f.condition||'').trim()){wx.showToast({title:'请填写自定义培养条件',icon:'none'});return}
    if(this.data.saveAsTemplate)templateStore.saveTemplate(f)
    const cell=storage.createCell(f)
    wx.showToast({title:this.data.fromShare?'开始你的细胞日记':'已建立',icon:'success'})
    setTimeout(()=>wx.redirectTo({url:`/pages/cell/cell?id=${cell.id}`}),350)
  }
})
