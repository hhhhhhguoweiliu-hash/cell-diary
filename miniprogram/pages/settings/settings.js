const storage=require('../../utils/storage')
const templateStore=require('../../utils/templates')
const cloudSync=require('../../utils/cloud-sync')
const accountStore=require('../../utils/account-profile')
const recordOperations=require('../../utils/record-operations')

function escapeCsv(value){const s=String(value==null?'':value);return `"${s.replace(/"/g,'""')}"`}
function buildCsv(records){const headers=['时间','细胞档案ID','细胞名称','实验分组','标签','关键记录','汇合度','形态','操作','孔板编号','孔板规格','孔位','接种密度','每孔体积','备注'];const rows=records.map(r=>{const p=recordOperations.normalizePlating(r);return [new Date(r.createdAt).toLocaleString(),r.cellId,r.cellName,r.experimentGroup||'',(r.tags||[]).join(' / '),r.isKey?'是':'否',r.confluence,r.morphology,recordOperations.operationText(r),p.plateId,recordOperations.effectivePlateFormat(p),p.wells.join(' / '),p.seedingDensity,p.volume,r.note]});return '\uFEFF'+[headers,...rows].map(row=>row.map(escapeCsv).join(',')).join('\n')}
function backup(){const p=storage.buildBackup();p.templates=templateStore.getCustomTemplates();return p}
function bytesText(bytes){const n=Number(bytes||0);if(n<1024)return `${n} B`;if(n<1024*1024)return `${(n/1024).toFixed(1)} KB`;if(n<1024*1024*1024)return `${(n/1024/1024).toFixed(1)} MB`;return `${(n/1024/1024/1024).toFixed(2)} GB`}
function normalizeAccountProfile(profile){if(!profile||!profile.linked)return null;return Object.assign({},profile,{userIdShort:profile.userId?String(profile.userId).slice(-8):''})}
function removeSavedLocalImages(records){;(records||[]).forEach(r=>(Array.isArray(r.images)?r.images:[]).forEach(filePath=>{if(String(filePath||'').indexOf('wxfile://')===0)wx.removeSavedFile({filePath,fail:()=>{}})}))}
function clearAuxiliaryLocalData(){
  templateStore.clearCustomTemplates();wx.removeStorageSync('cell_diary_help_history_v1');wx.removeStorageSync('cell_diary_feedback')
  try{const keys=(wx.getStorageInfoSync().keys||[]).filter(key=>String(key).indexOf('cell_diary_share_prompt_v1_')===0);keys.forEach(key=>wx.removeStorageSync(key))}catch(err){}
}

Page({
 data:{
   appVersion:require('../../version.json').version,cellCount:0,recordCount:0,archived:[],templates:[],envId:cloudSync.ENV_ID,pairCode:'',pairExpireText:'',syncing:false,
   cloudConsent:false,imageCloudConsent:false,cloudUsageText:'未启用',cloudQuotaText:'未开通',cloudRemainingText:'—',cloudPlanText:'本地优先',cloudPlanActive:false,
   accountLinked:false,accountProfile:null,accountEditing:false,accountNickname:'',accountAvatarPath:'',accountAvatarFileID:'',accountBusy:false,
   importText:'',showImportPanel:false
 },
 onShow(){this.load();this.refreshUsage()},
 load(){
   const cells=storage.getCells(),cached=accountStore.isLinked()?normalizeAccountProfile(accountStore.getCachedProfile()):null
   this.setData({
     cellCount:cells.filter(c=>!c.archived).length,recordCount:storage.getAllRecords().length,archived:cells.filter(c=>c.archived),templates:templateStore.getCustomTemplates(),
     cloudConsent:cloudSync.hasConsent(),imageCloudConsent:cloudSync.hasImageConsent(),
     accountLinked:!!cached,accountProfile:cached,
     accountNickname:this.data.accountEditing?this.data.accountNickname:(cached&&cached.nickname||''),
     accountAvatarPath:this.data.accountEditing?this.data.accountAvatarPath:(cached&&cached.avatarFileID||''),accountAvatarFileID:cached&&cached.avatarFileID||''
   })
 },
 async startWechatLogin(){
   if(this.data.accountBusy)return
   wx.showModal({title:'建立微信账号？',content:'账号只用于识别你本人，以及以后显示课题组成员、Help 回复者和跨端账号关系。只有你主动保存时才会上传所选昵称和头像；不会因此自动开启 Cell / Record 云同步，也不会上传你的实验记录。',confirmText:'继续',cancelText:'暂不登录',success:async r=>{
     if(!r.confirm)return
     this.setData({accountBusy:true});wx.showLoading({title:'连接微信账号',mask:true})
     try{const profile=normalizeAccountProfile(await accountStore.getProfile());if(profile){this.setData({accountLinked:true,accountProfile:profile,accountNickname:profile.nickname||'',accountAvatarPath:profile.avatarFileID||'',accountAvatarFileID:profile.avatarFileID||'',accountEditing:false});wx.showToast({title:'微信账号已关联',icon:'success'})}else{this.setData({accountEditing:true,accountNickname:'',accountAvatarPath:'',accountAvatarFileID:''});wx.showToast({title:'请选择昵称和头像',icon:'none'})}}
     catch(err){wx.showModal({title:'账号连接失败',content:String(err&&err.message||'ACCOUNT_PROFILE_FAILED'),showCancel:false})}
     finally{wx.hideLoading();this.setData({accountBusy:false})}
   }})
 },
 onChooseAvatar(e){this.setData({accountAvatarPath:e.detail&&e.detail.avatarUrl||''})},
 onNicknameInput(e){this.setData({accountNickname:e.detail.value||''})},
 editWechatProfile(){const profile=this.data.accountProfile||{};this.setData({accountEditing:true,accountNickname:profile.nickname||'',accountAvatarPath:profile.avatarFileID||'',accountAvatarFileID:profile.avatarFileID||''})},
 cancelAccountEdit(){const profile=this.data.accountProfile||{};this.setData({accountEditing:false,accountNickname:profile.nickname||'',accountAvatarPath:profile.avatarFileID||'',accountAvatarFileID:profile.avatarFileID||''})},
 async saveWechatProfile(){
   if(this.data.accountBusy)return
   const nickname=String(this.data.accountNickname||'').trim();if(!nickname){wx.showToast({title:'请填写昵称',icon:'none'});return}
   this.setData({accountBusy:true});wx.showLoading({title:'保存账号资料',mask:true})
   try{const profile=normalizeAccountProfile(await accountStore.saveProfile({nickname,avatarPath:this.data.accountAvatarPath,avatarFileID:this.data.accountAvatarFileID}));this.setData({accountLinked:true,accountProfile:profile,accountEditing:false,accountNickname:profile.nickname||'',accountAvatarPath:profile.avatarFileID||'',accountAvatarFileID:profile.avatarFileID||''});wx.showToast({title:'账号资料已保存',icon:'success'})}
   catch(err){const message=String(err&&err.message||'ACCOUNT_PROFILE_FAILED');wx.showModal({title:'保存失败',content:message==='CONTENT_SECURITY_REJECTED'?'昵称未通过内容安全检查，请修改后重试。':message,showCancel:false})}
   finally{wx.hideLoading();this.setData({accountBusy:false})}
 },
 deleteWechatProfile(){
   if(this.data.accountBusy)return
   wx.showModal({title:'删除微信账号资料？',content:'会删除显微日记云端保存的昵称和头像，并解除本机账号资料显示。不会删除你的 Cell / Record、备份、Help Case 或课题组数据；这些数据仍按各自的删除规则管理。',confirmText:'删除资料',confirmColor:'#B44A52',success:async r=>{
     if(!r.confirm)return
     this.setData({accountBusy:true});wx.showLoading({title:'删除账号资料',mask:true})
     try{await accountStore.deleteProfile();this.setData({accountLinked:false,accountProfile:null,accountEditing:false,accountNickname:'',accountAvatarPath:'',accountAvatarFileID:''});wx.showToast({title:'账号资料已删除',icon:'success'})}
     catch(err){wx.showModal({title:'删除失败',content:String(err&&err.message||'ACCOUNT_PROFILE_FAILED'),showCancel:false})}
     finally{wx.hideLoading();this.setData({accountBusy:false})}
   }})
 },
 async refreshUsage(){
   if(!cloudSync.hasConsent()){this.setData({cloudUsageText:'未启用',cloudQuotaText:'未开通',cloudRemainingText:'—',cloudPlanText:'本地优先',cloudPlanActive:false,cloudConsent:false,imageCloudConsent:false});return}
   try{
     const usage=await cloudSync.getUsage()
     this.setData({cloudUsageText:bytesText(usage.usedBytes),cloudQuotaText:Number(usage.quotaBytes||0)>0?bytesText(usage.quotaBytes):'未开通',cloudRemainingText:Number(usage.quotaBytes||0)>0?bytesText(usage.remainingBytes):'—',cloudPlanText:usage.plan||'free-text',cloudPlanActive:!!usage.planActive,cloudConsent:true,imageCloudConsent:cloudSync.hasImageConsent()})
   }catch(err){this.setData({cloudUsageText:'暂不可用',cloudPlanText:'文字同步已启用',cloudConsent:true,imageCloudConsent:cloudSync.hasImageConsent()})}
 },
 async enableCloudSync(){
   try{await cloudSync.requestConsent();this.setData({cloudConsent:true});await this.syncExisting();this.refreshUsage()}
   catch(err){if(String(err&&err.message)!=='CLOUD_CONSENT_REQUIRED')wx.showToast({title:'未启用文字同步',icon:'none'})}
 },
 disableCloudSync(){
   if(!cloudSync.hasConsent())return
   wx.showModal({title:'停用文字云同步？',content:'停用后，新的 Cell / Record 只保存在本机；图片同步也会同时关闭。已经存在的云端副本和图片不会被静默删除。',confirmText:'停用',confirmColor:'#B44A52',success:async r=>{
     if(!r.confirm)return
     this.setData({syncing:true})
     try{await cloudSync.revokeTextSync();this.setData({cloudConsent:false,imageCloudConsent:false,cloudUsageText:'未启用',cloudQuotaText:'未开通',cloudRemainingText:'—',cloudPlanText:'本地优先',pairCode:''});wx.showToast({title:'已改为仅本地',icon:'success'})}
     catch(err){wx.showModal({title:'停用失败',content:String(err&&err.message||'SYNC_FAILED'),showCancel:false})}
     finally{this.setData({syncing:false})}
   }})
 },
 async enableImageSync(){
   if(this.data.syncing)return
   this.setData({syncing:true})
   try{await cloudSync.requestImageConsent();this.setData({imageCloudConsent:true,cloudConsent:true});await this.refreshUsage();wx.showToast({title:'图片授权已开启',icon:'success'})}
   catch(err){if(String(err&&err.message)!=='IMAGE_SYNC_CONSENT_REQUIRED')wx.showModal({title:'未开启图片同步',content:String(err&&err.message||'SYNC_FAILED'),showCancel:false})}
   finally{this.setData({syncing:false})}
 },
 disableImageSync(){
   if(!cloudSync.hasImageConsent())return
   wx.showModal({title:'关闭图片云同步？',content:'关闭后不会再新增图片上传；已有云端图片不会自动删除，仍可查看、下载或手动删除。',confirmText:'关闭',confirmColor:'#B44A52',success:async r=>{
     if(!r.confirm)return
     this.setData({syncing:true})
     try{await cloudSync.revokeImageSync();this.setData({imageCloudConsent:false});wx.showToast({title:'图片同步已关闭',icon:'success'})}
     catch(err){wx.showModal({title:'关闭失败',content:String(err&&err.message||'SYNC_FAILED'),showCancel:false})}
     finally{this.setData({syncing:false});this.refreshUsage()}
   }})
 },
 async syncExisting(){
   if(this.data.syncing)return
   try{await cloudSync.requestConsent()}catch(err){return}
   this.setData({syncing:true,cloudConsent:true});wx.showLoading({title:'同步文字记录',mask:true})
   try{await cloudSync.seed(storage.getCells(),storage.getAllRecords());await cloudSync.flush();wx.showToast({title:'文字记录已同步',icon:'success'})}
   catch(err){wx.showModal({title:'同步失败',content:String(err&&err.message||'SYNC_FAILED'),showCancel:false})}
   finally{wx.hideLoading();this.setData({syncing:false});this.refreshUsage()}
 },
 async pullCloudText(){
   if(this.data.syncing)return
   try{await cloudSync.requestConsent()}catch(err){return}
   this.setData({syncing:true,cloudConsent:true});wx.showLoading({title:'合并云端文字',mask:true})
   try{const snapshot=await cloudSync.downloadSnapshot();const result=storage.mergeCloudSnapshot(snapshot);this.load();wx.showModal({title:'同步完成',content:`新增 ${result.cellsAdded} 个 Cell、${result.recordsAdded} 条记录；更新 ${result.cellsUpdated} 个 Cell、${result.recordsUpdated} 条记录。本机图片路径没有被云端文字覆盖。`,showCancel:false})}
   catch(err){wx.showModal({title:'拉取失败',content:String(err&&err.message||'SYNC_FAILED'),showCancel:false})}
   finally{wx.hideLoading();this.setData({syncing:false});this.refreshUsage()}
 },
 async createWebPairCode(){
   if(this.data.syncing)return
   try{await cloudSync.requestConsent()}catch(err){return}
   this.setData({syncing:true,cloudConsent:true});wx.showLoading({title:'生成连接码',mask:true})
   try{await cloudSync.seed(storage.getCells(),storage.getAllRecords());const result=await cloudSync.createPairCode();this.setData({pairCode:result.code||'',pairExpireText:'10 分钟内在电脑网页版输入'})}
   catch(err){wx.showModal({title:'生成失败',content:String(err&&err.message||'PAIR_CODE_FAILED'),showCancel:false})}
   finally{wx.hideLoading();this.setData({syncing:false})}
 },
 copyPairCode(){if(this.data.pairCode)wx.setClipboardData({data:this.data.pairCode})},
 openFeedback(){wx.navigateTo({url:'/pages/feedback/feedback'})},
 writeAndShare(fileName,data){
   const path=`${wx.env.USER_DATA_PATH}/${fileName}`
   wx.getFileSystemManager().writeFile({filePath:path,data,encoding:'utf8',success:()=>{if(typeof wx.shareFileMessage==='function')wx.shareFileMessage({filePath:path,fileName,fail:()=>wx.showToast({title:'文件已生成',icon:'none'})});else wx.showToast({title:'文件已生成',icon:'success'})},fail:()=>wx.showToast({title:'导出失败',icon:'none'})})
 },
 exportCsv(){const r=storage.getAllRecords();if(!r.length)return wx.showToast({title:'暂无记录',icon:'none'});this.writeAndShare(`显微日记_${Date.now()}.csv`,buildCsv(r))},
 exportBackup(){this.writeAndShare(`显微日记备份_${Date.now()}.json`,JSON.stringify(backup(),null,2))},
 openImportPanel(){this.setData({showImportPanel:true,importText:''})},closeImportPanel(){this.setData({showImportPanel:false,importText:''})},onImportInput(e){this.setData({importText:e.detail.value||''})},
 importFromTextarea(){
   const text=String(this.data.importText||'').trim();if(!text){wx.showToast({title:'请粘贴备份 JSON 内容',icon:'none'});return}
   let payload=null;try{payload=JSON.parse(text)}catch(err){wx.showToast({title:'JSON 格式无效',icon:'none'});return}
   if(!payload||!Array.isArray(payload.cells)||!Array.isArray(payload.records)){wx.showToast({title:'备份内容不完整',icon:'none'});return}
   wx.showModal({title:'恢复这份备份？',content:`会覆盖当前本机的 Cell / Record / 自定义模板。备份包含 ${payload.cells.length} 个细胞档案、${payload.records.length} 条记录。JSON 不包含显微图片二进制文件，跨设备恢复不能还原只存在本机的图片。恢复本身不会自动启用云同步。`,confirmText:'确认恢复',confirmColor:'#245C45',success:m=>{
     if(!m.confirm)return;storage.restoreBackup(payload);templateStore.importCustomTemplates(payload.templates||[]);this.setData({showImportPanel:false,importText:''});this.load();wx.showToast({title:'恢复完成',icon:'success'})
   }})
 },
 removeTemplate(e){const id=e.currentTarget.dataset.id;if(!id)return;wx.showModal({title:'删除这个模板？',content:'只删除常用模板，不会删除已经建立的 Cell 或历史记录。',success:r=>{if(r.confirm){templateStore.removeTemplate(id);this.load()}}})},
 restoreCell(e){storage.archiveCell(e.currentTarget.dataset.id,false);this.load();wx.showToast({title:'已恢复培养批次',icon:'success'})},
 clearDemo(){wx.showModal({title:'清除体验数据',content:'只删除示例数据，不影响你的真实记录。',success:r=>{if(r.confirm){storage.getCells().filter(c=>c.isDemo).forEach(c=>storage.removeCell(c.id));this.load()}}})},
 clearAll(){
   const cloudEnabled=cloudSync.hasConsent()
   wx.showModal({title:'清空全部本地数据？',content:`会删除本机 Cell、Record、持久化显微图片、自定义模板、求助访问历史和本地反馈草稿。${cloudEnabled?'当前已启用云同步，还会请求删除你的云端 Cell/Record 与其手动上传的记录图片。':'当前未启用云同步，本次操作不会访问或删除历史云端副本。'} 已主动发布的 Help Case / 课题组案例属于独立共享对象，不会在这里静默删除；如需撤回，请在对应求助页单独删除。微信账号昵称/头像属于独立账号资料，也不会因为清空实验数据而删除。建议先导出 JSON 备份。`,confirmText:'确认清空',confirmColor:'#B44A52',success:r=>{
     if(!r.confirm)return;removeSavedLocalImages(storage.getAllRecords());storage.clearAll();clearAuxiliaryLocalData();if(cloudEnabled)cloudSync.flush().catch(()=>{});this.load();wx.showToast({title:'本机数据已清空',icon:'success'})
   }})
 }
})