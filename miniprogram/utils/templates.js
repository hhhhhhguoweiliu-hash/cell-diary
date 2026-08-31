const KEY='cell_diary_templates_v1'

const BUILT_INS=[
  {id:'builtin_arpe19',label:'ARPE-19',name:'ARPE-19',vessel:'',condition:'常氧',medium:'',note:'',builtin:true},
  {id:'builtin_hek293t',label:'HEK293T',name:'HEK293T',vessel:'',condition:'常氧',medium:'',note:'',builtin:true},
  {id:'builtin_blank',label:'空白模板',name:'',vessel:'',condition:'',medium:'',note:'',builtin:true}
]

function uid(){return `tpl_${Date.now()}_${Math.random().toString(36).slice(2,8)}`}
function getCustomTemplates(){return wx.getStorageSync(KEY)||[]}
function saveCustomTemplates(items){wx.setStorageSync(KEY,Array.isArray(items)?items:[])}
function getTemplates(){return BUILT_INS.concat(getCustomTemplates())}
function fromForm(form){
  const name=(form.name||'').trim(),condition=form.condition||'',vessel=form.vessel||''
  return {
    id:uid(),label:[name,condition,vessel].filter(Boolean).join(' · ')||'常用模板',name,vessel,
    condition,medium:(form.medium||'').trim(),note:'',builtin:false,createdAt:Date.now()
  }
}
function saveTemplate(form){
  const item=fromForm(form)
  const list=getCustomTemplates().filter(x=>!(x.name===item.name&&x.vessel===item.vessel&&x.condition===item.condition&&x.medium===item.medium))
  list.unshift(item);saveCustomTemplates(list.slice(0,12));return item
}
function removeTemplate(id){saveCustomTemplates(getCustomTemplates().filter(x=>x.id!==id))}
function importCustomTemplates(items){
  const safe=(Array.isArray(items)?items:[]).filter(x=>x&&x.id&&x.name!==undefined).map(x=>Object.assign({},x,{builtin:false}))
  saveCustomTemplates(safe.slice(0,12));return safe
}
function clearCustomTemplates(){saveCustomTemplates([])}

module.exports={getTemplates,getCustomTemplates,saveTemplate,removeTemplate,importCustomTemplates,clearCustomTemplates}
