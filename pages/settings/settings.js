const storage=require('../../utils/storage')
const templateStore=require('../../utils/templates')
const cloudSync=require('../../utils/cloud-sync')
const recordOperations=require('../../utils/record-operations')

function escapeCsv(value){const s=String(value==null?'':value);return `"${s.replace(/"/g,'""')}"`}
function buildCsv(records){const headers=['时间','细胞档案ID','细胞名称','实验分组','标签','关键记录','汇合度','形态','操作','孔板编号','孔板规格','孔位','接种密度','每孔体积','备注'];const rows=records.map(r=>{const p=recordOperations.normalizePlating(r);return [new Date(r.createdAt).toLocaleString(),r.cellId,r.cellName,r.experimentGroup||'',(r.tags||[]).join(' / '),r.isKey?'是':'否',r.confluence,r.morphology,recordOperations.operationText(r),p.plateId,recordOperations.effectivePlateFormat(p),p.wells.join(' / '),p.seedingDensity,p.volume,r.note]});return '\uFEFF'+[headers,...rows].map(row=>row.map(escapeCsv).join(',')).join('\n')}
function backup(){const p=storage.buildBackup();p.templates=templateStore.getCustomTemplates();return p}
function bytesText(bytes){const n=Number(bytes||0);if(n<1024)return `${n} B`;if(n<1024*1024)return `${(n/1024).toFixed(1)} KB`;if(n<1024*1024*1024)return `${(n/1024/1024).toFixed(1)} MB`;return `${(n/1024/1024/1024).toFixed(2)} GB`}
function removeSavedLocalImages(records){
  ;(records||[]).forEach(r=>(Array.isArray(r.images)?r.images:[]).forEach(filePath=>{
    if(String(filePath||'').indexOf('wxfile://')===0)wx.removeSavedFile({filePath,fail:()=>{}})
  }))
}
function clearAuxiliaryLocalData(){
  templateStore.clearCustomTemplates()
  wx.removeStorageSync('cell_diary_help_history_v1')
  wx.removeStorageSync('cell_diary_feedback')
  try{
    const keys=(wx.getStorageInfoSync().keys||[]).filter(key=>String(key).indexOf('cell_diary_share_prompt_v1_')===0)
    keys.forEach(key=>wx.removeStorageSync(key))
  }catch(err){}
}

Page({
 data:{cellCount:0,recordCount:0,archived:[],templates:[],envId:cloudSync.ENV_ID,pairCode:'',pairExpireText:'',syncing:false,cloudConsent:false,cloudUsageText:'未启用',cloudPlanText:'本地优先'},
 onShow(){this.load();this.refreshUsage()},
 load(){const cells=storage.getCells();this.setData({cellCount:cells.filter(c=>!c.archived).length,recordCount:storage.getAllRecords().length,archived:cells.filter(c=>c.archived),templates:templateStore.getCustomTemplates(),cloudConsent:cloudSync.hasConsent()})},
 async refreshUsage(){
   if(!cloudSync.hasConsent()){this.setData({cloudUsageText:'未启用',cloudPlanText:'本地优先',cloudConsent:false});return}
   try{const usage=await cloudSync.getUsage();this.setData({cloudUsageText:bytesText(usage.usedBytes),cloudPlanText:usage.plan==='beta-manual-upload'?'Beta · 图片手动上传':'云端空间',cloudConsent:true})}catch(err){this.setData({cloudUsageText:'暂不可用',cloudPlanText:'云同步已启用',cloudConsent:true})}
 },
 async enableCloudSync(){
   try{
     await cloudSync.requestConsent()
     this.setData({cloudConsent:true})
     await this.syncExisting()
     this.refreshUsage()
   }catch(err){if(String(err&&err.message)!=='CLOUD_CONSENT_REQUIRED')wx.showToast({title:'未启用云同步',icon:'none'})}
 },
 disableCloudSync(){
   if(!cloudSync.hasConsent())return
   wx.showModal({
     title:'停用云同步？',
     content:'停用后，新的 Cell / Record 只保存在本机，不再自动发送到云端。已经存在的云端副本不会被静默删除；如需删除，请先保持云同步启用并使用对应删除/清空功能。',
     confirmText:'停用',confirmColor:'#B44A52',
     success:r=>{if(r.confirm){cloudSync.setConsent(false);this.setData({cloudConsent:false,cloudUsageText:'未启用',cloudPlanText:'本地优先',pairCode:''});wx.showToast({title:'已改为仅本地',icon:'success'})}}
   })
 },
 async syncExisting(){
   if(this.data.syncing)return
   try{await cloudSync.requestConsent()}catch(err){return}
   this.setData({syncing:true,cloudConsent:true});wx.showLoading({title:'同步文字记录',mask:true})
   try{
     await cloudSync.seed(storage.getCells(),storage.getAllRecords())
     await cloudSync.flush()
     wx.showToast({title:'文字记录已同步',icon:'success'})
   }catch(err){wx.showModal({title:'同步失败',content:String(err&&err.message||'SYNC_FAILED'),showCancel:false})}
   finally{wx.hideLoading();this.setData({syncing:false});this.refreshUsage()}
 },
 async createWebPairCode(){
   if(this.data.syncing)return
   try{await cloudSync.requestConsent()}catch(err){return}
   this.setData({syncing:true,cloudConsent:true});wx.showLoading({title:'生成连接码',mask:true})
   try{
     await cloudSync.seed(storage.getCells(),storage.getAllRecords())
     const result=await cloudSync.createPairCode()
     this.setData({pairCode:result.code||'',pairExpireText:'10 分钟内在电脑网页版输入'})
   }catch(err){wx.showModal({title:'生成失败',content:String(err&&err.message||'PAIR_CODE_FAILED'),showCancel:false})}
   finally{wx.hideLoading();this.setData({syncing:false})}
 },
 copyPairCode(){if(this.data.pairCode)wx.setClipboardData({data:this.data.pairCode})},
 openFeedback(){wx.navigateTo({url:'/pages/feedback/feedback'})},
 writeAndShare(fileName,data){
   const path=`${wx.env.USER_DATA_PATH}/${fileName}`
   wx.getFileSystemManager().writeFile({filePath:path,data,encoding:'utf8',success:()=>{
     if(typeof wx.shareFileMessage==='function')wx.shareFileMessage({filePath:path,fileName,fail:()=>wx.showToast({title:'文件已生成',icon:'none'})})
     else wx.showToast({title:'文件已生成',icon:'success'})
   },fail:()=>wx.showToast({title:'导出失败',icon:'none'})})
 },
 exportCsv(){const r=storage.getAllRecords();if(!r.length)return wx.showToast({title:'暂无记录',icon:'none'});this.writeAndShare(`显微日记_${Date.now()}.csv`,buildCsv(r))},
 exportBackup(){this.writeAndShare(`显微日记备份_${Date.now()}.json`,JSON.stringify(backup(),null,2))},
 importBackup(){
   wx.chooseMessageFile({count:1,type:'file',extension:['json'],success:res=>{
     const file=res.tempFiles&&res.tempFiles[0];if(!file)return
     wx.getFileSystemManager().readFile({filePath:file.path,encoding:'utf8',success:r=>{
       try{
         const payload=JSON.parse(r.data)
         if(!payload||!Array.isArray(payload.cells)||!Array.isArray(payload.records))throw new Error('INVALID_BACKUP')
         wx.showModal({
           title:'恢复这份备份？',
           content:`会覆盖当前本机的 Cell / Record / 自定义模板。备份包含 ${payload.cells.length} 个细胞档案、${payload.records.length} 条记录。JSON 不包含显微图片二进制文件，跨设备恢复不能还原只存在本机的图片。恢复本身不会自动启用云同步。`,
           confirmText:'确认恢复',confirmColor:'#245C45',
           success:m=>{
             if(!m.confirm)return
             storage.restoreBackup(payload)
             templateStore.importCustomTemplates(payload.templates||[])
             this.load()
             wx.showToast({title:'恢复完成',icon:'success'})
           }
         })
       }catch(err){wx.showToast({title:'备份文件无效',icon:'none'})}
     },fail:()=>wx.showToast({title:'读取文件失败',icon:'none'})})
   }})
 },
 removeTemplate(e){
   const id=e.currentTarget.dataset.id;if(!id)return
   wx.showModal({title:'删除这个模板？',content:'只删除常用模板，不会删除已经建立的 Cell 或历史记录。',success:r=>{if(r.confirm){templateStore.removeTemplate(id);this.load()}}})
 },
 restoreCell(e){storage.archiveCell(e.currentTarget.dataset.id,false);this.load();wx.showToast({title:'已恢复培养批次',icon:'success'})},
 clearDemo(){wx.showModal({title:'清除体验数据',content:'只删除示例数据，不影响你的真实记录。',success:r=>{if(r.confirm){storage.getCells().filter(c=>c.isDemo).forEach(c=>storage.removeCell(c.id));this.load()}}})},
 clearAll(){
   const cloudEnabled=cloudSync.hasConsent()
   wx.showModal({
     title:'清空全部本地数据？',
     content:`会删除本机 Cell、Record、持久化显微图片、自定义模板、求助访问历史和本地反馈草稿。${cloudEnabled?'当前已启用云同步，还会请求删除你的云端 Cell/Record 与其手动上传的记录图片。':'当前未启用云同步，本次操作不会访问或删除历史云端副本。'} 已主动发布的 Help Case / 课题组案例属于独立共享对象，不会在这里静默删除；如需撤回，请在对应求助页单独删除。建议先导出 JSON 备份。`,
     confirmText:'确认清空',confirmColor:'#B44A52',
     success:r=>{
       if(!r.confirm)return
       removeSavedLocalImages(storage.getAllRecords())
       storage.clearAll()
       clearAuxiliaryLocalData()
       if(cloudEnabled)cloudSync.flush().catch(()=>{})
       this.load()
       wx.showToast({title:'本机数据已清空',icon:'success'})
     }
   })
 }
})
