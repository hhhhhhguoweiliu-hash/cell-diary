const storage=require('../../utils/storage')
const templateStore=require('../../utils/templates')
const cloudSync=require('../../utils/cloud-sync')
function escapeCsv(value){const s=String(value==null?'':value);return `"${s.replace(/"/g,'""')}"`}
function buildCsv(records){
  const headers=['时间','细胞档案ID','细胞名称','实验分组','记录标签','关键记录','代次','培养条件','汇合度(%)','形态','培养基','操作','状态','疑似污染','脱落/死细胞增多','下次事项','下次日期','备注','图片数量','收藏图片数','图片备注']
  const score={good:'良好',watch:'观察',bad:'异常'}
  const rows=records.map(r=>{
    const imageMeta=storage.normalizeImageMeta(r)
    return [new Date(r.createdAt).toLocaleString(),r.cellId,r.cellName,r.experimentGroup||'',(Array.isArray(r.tags)?r.tags:[]).join(' / '),r.isKey?'是':'否',r.passage,r.condition,r.confluence,r.morphology,r.medium,r.operation,score[r.score]||'',r.contamination?'是':'否',r.detachment?'是':'否',r.nextActionType,r.nextActionDate,r.note,(r.images||[]).length,imageMeta.filter(x=>x.favorite).length,imageMeta.map((x,i)=>x.note?`图${i+1}: ${x.note}`:'').filter(Boolean).join(' / ')]
  })
  return '\uFEFF'+[headers,...rows].map(row=>row.map(escapeCsv).join(',')).join('\n')
}
function fullBackup(){const payload=storage.buildBackup();payload.templates=templateStore.getCustomTemplates();return payload}
function portableBackup(){
  const payload=fullBackup()
  payload.imageBackup='metadata-only'
  payload.records=payload.records.map(r=>Object.assign({},r,{localImageCount:(r.images||[]).length,images:[]}))
  return payload
}
function cloudError(err){
  const msg=String((err&&err.message)||err||'')
  if(msg.indexOf('CLOUD_NOT_CONFIGURED')>=0)return '请先填写云环境 ID'
  if(msg.indexOf('CLOUD_UNAVAILABLE')>=0)return '当前基础库不支持云开发'
  if(msg.indexOf('CLOUD_BACKUP_NOT_FOUND')>=0)return '云端还没有备份'
  return '请检查云环境、数据库集合和权限'
}
Page({
  data:{cellCount:0,recordCount:0,archived:[],templates:[],envId:'',cloudConfigured:false},
  onShow(){this.load()},
  load(){
    const cells=storage.getCells(),config=cloudSync.getConfig()
    this.setData({cellCount:cells.filter(c=>!c.archived).length,recordCount:storage.getAllRecords().length,archived:cells.filter(c=>c.archived),templates:templateStore.getCustomTemplates(),envId:config.envId||'',cloudConfigured:!!config.envId})
  },
  writeAndShare(fileName,data){
    const path=`${wx.env.USER_DATA_PATH}/${fileName}`;const fs=wx.getFileSystemManager()
    fs.writeFile({filePath:path,data,encoding:'utf8',success:()=>{if(typeof wx.shareFileMessage==='function')wx.shareFileMessage({filePath:path,fileName,fail:()=>wx.showToast({title:'文件已生成',icon:'none'})});else wx.showToast({title:'文件已生成',icon:'success'})},fail:()=>wx.showToast({title:'导出失败',icon:'none'})})
  },
  exportCsv(){const records=storage.getAllRecords();if(!records.length){wx.showToast({title:'暂无记录',icon:'none'});return}this.writeAndShare(`细胞日记本_${Date.now()}.csv`,buildCsv(records))},
  exportBackup(){this.writeAndShare(`细胞日记本备份_${Date.now()}.json`,JSON.stringify(fullBackup(),null,2))},
  importBackup(){
    wx.chooseMessageFile({count:1,type:'file',extension:['json'],success:res=>{
      const file=res.tempFiles&&res.tempFiles[0];if(!file)return
      wx.getFileSystemManager().readFile({filePath:file.path,encoding:'utf8',success:r=>{
        try{
          const payload=JSON.parse(r.data)
          if(!payload||!Array.isArray(payload.cells)||!Array.isArray(payload.records))throw new Error('INVALID_BACKUP')
          wx.showModal({title:'恢复这份备份？',content:`将覆盖当前本机数据。备份包含 ${payload.cells.length} 个细胞档案、${payload.records.length} 条记录。JSON 不包含可跨设备恢复的图片文件。`,confirmText:'恢复',success:m=>{
            if(!m.confirm)return
            storage.restoreBackup(payload);templateStore.importCustomTemplates(payload.templates||[]);this.load();wx.showToast({title:'恢复完成',icon:'success'})
          }})
        }catch(e){wx.showToast({title:'备份文件无效',icon:'none'})}
      },fail:()=>wx.showToast({title:'读取文件失败',icon:'none'})})
    }})
  },
  removeTemplate(e){templateStore.removeTemplate(e.currentTarget.dataset.id);this.load();wx.showToast({title:'模板已删除',icon:'success'})},
  onEnvInput(e){this.setData({envId:e.detail.value})},
  saveCloudEnv(){const config=cloudSync.setEnvId(this.data.envId);this.setData({envId:config.envId,cloudConfigured:!!config.envId});wx.showToast({title:config.envId?'已保存':'已关闭',icon:'success'})},
  async cloudUpload(){
    if(!cloudSync.isConfigured()){wx.showToast({title:'先填写云环境 ID',icon:'none'});return}
    wx.showLoading({title:'备份中'})
    try{await cloudSync.uploadBackup(portableBackup());wx.hideLoading();wx.showToast({title:'云备份完成',icon:'success'})}catch(e){wx.hideLoading();wx.showToast({title:cloudError(e),icon:'none'})}
  },
  async cloudRestore(){
    if(!cloudSync.isConfigured()){wx.showToast({title:'先填写云环境 ID',icon:'none'});return}
    wx.showLoading({title:'读取云备份'})
    try{
      const payload=await cloudSync.downloadLatest();wx.hideLoading()
      wx.showModal({title:'恢复最新云备份？',content:`将覆盖当前本机数据。云端包含 ${payload.cells.length} 个细胞档案、${payload.records.length} 条记录；当前云备份不包含显微图片。`,confirmText:'恢复',success:r=>{if(r.confirm){storage.restoreBackup(payload);templateStore.importCustomTemplates(payload.templates||[]);this.load();wx.showToast({title:'恢复完成',icon:'success'})}}})
    }catch(e){wx.hideLoading();wx.showToast({title:cloudError(e),icon:'none'})}
  },
  restoreCell(e){storage.archiveCell(e.currentTarget.dataset.id,false);this.load();wx.showToast({title:'已恢复',icon:'success'})},
  clearAll(){
    wx.showModal({title:'清空全部数据',content:'会删除所有细胞档案、观察记录和自定义模板，无法恢复。建议先导出 JSON 备份。',confirmText:'确认清空',confirmColor:'#B44A52',success:res=>{
      if(!res.confirm)return
      storage.getAllRecords().forEach(r=>(r.images||[]).forEach(p=>{if(p.indexOf('wxfile://')===0)wx.removeSavedFile({filePath:p})}))
      storage.clearAll();templateStore.clearCustomTemplates();this.load();wx.showToast({title:'已清空',icon:'success'})
    }})
  }
})
