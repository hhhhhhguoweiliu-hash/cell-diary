const storage=require('../../utils/storage')
const fmt=require('../../utils/format')
Page({
  data:{
    vessels:['6孔板','12孔板','24孔板','96孔板','T25培养瓶','T75培养瓶','培养皿','共聚焦皿','其他'],
    conditions:['常氧','缺氧','处理组','对照组','其他'],
    actions:['','换液','传代','加药','观察/拍照','其他'],
    form:{name:'',alias:'',passage:'',vessel:'',condition:'',medium:'',startedAt:fmt.formatDate(),nextActionType:'',nextActionDate:'',note:''}
  },
  onInput(e){this.setData({[`form.${e.currentTarget.dataset.key}`]:e.detail.value})},
  onVesselChange(e){this.setData({'form.vessel':this.data.vessels[e.detail.value]})},
  onConditionChange(e){this.setData({'form.condition':this.data.conditions[e.detail.value]})},
  onActionChange(e){this.setData({'form.nextActionType':this.data.actions[e.detail.value]})},
  onDateChange(e){this.setData({[`form.${e.currentTarget.dataset.key}`]:e.detail.value})},
  save(){
    const f=this.data.form
    if(!f.name.trim()){wx.showToast({title:'请填写细胞名称',icon:'none'});return}
    const cell=storage.createCell(f)
    wx.showToast({title:'已建立',icon:'success'})
    setTimeout(()=>wx.redirectTo({url:`/pages/cell/cell?id=${cell.id}`}),350)
  }
})
