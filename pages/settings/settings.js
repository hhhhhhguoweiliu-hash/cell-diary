const storage=require('../../utils/storage')
const templateStore=require('../../utils/templates')
const cloudSync=require('../../utils/cloud-sync')
const recordOperations=require('../../utils/record-operations')
function escapeCsv(value){const s=String(value==null?'':value);return `"${s.replace(/"/g,'""')}"`}
function buildCsv(records){const headers=['时间','细胞档案ID','细胞名称','实验分组','标签','关键记录','汇合度','形态','操作','孔板编号','孔板规格','孔位','接种密度','每孔体积','备注'];const rows=records.map(r=>{const p=recordOperations.normalizePlating(r);return [new Date(r.createdAt).toLocaleString(),r.cellId,r.cellName,r.experimentGroup||'',(r.tags||[]).join(' / '),r.isKey?'是':'否',r.confluence,r.morphology,recordOperations.operationText(r),p.plateId,recordOperations.effectivePlateFormat(p),p.wells.join(' / '),p.seedingDensity,p.volume,r.note]});return '\uFEFF'+[headers,...rows].map(row=>row.map(escapeCsv).join(',')).join('\n')}
function backup(){const p=storage.buildBackup();p.templates=templateStore.getCustomTemplates();return p}
function bytesText(bytes){const n=Number(bytes||0);if(n<1024)return `${n} B`;if(n<1024*1024)return `${(n/1024).toFixed(1)} KB`;if(n<1024*1024*1024)return `${(n/1024/1024).toFixed(1)} MB`;return `${(n/1024/1024/1024).toFixed(2)} GB`}
Page({
 data:{cellCount:0,recordCount:0,archived:[],templates:[],envId:cloudSync.ENV_ID,pairCode:'',pairExpireText:'',syncing:false,cloudUsageText:'0 B',cloudPlanText:'Beta · 手动上传'},
 onShow(){this.load();this.refreshUsage()},
 load(){const cells=storage.getCells();this.setData({cellCount:cells.filter(c=>!c.archived).length,recordCount:storage.getAllRecords().length,archived:cells.filter(c=>c.archived),templates:templateStore.getCustomTemplates()})},
 async refreshUsage(){try{const usage=await cloudSync.getUsage();this.setData({cloudUsageText:bytesText(usage.usedBytes),cloudPlanText:usage.plan==='beta-manual-upload'?'Beta · 仅手动上传':'云端空间'})}catch(err){}},
 async syncExisting(){
   if(this.data.syncing)return
   this.setData({syncing:true});wx.showLoading({title:'同步文字记录',mask:true})
   try{
     await cloudSync.seed(storage.getCells(),storage.getAllRecords())
     await cloudSync.flush()
     wx.showToast({title:'文字记录已同步',icon:'success'})
   }catch(err){wx.showModal({title:'同步失败',content:String(err&&err.message||'SYNC_FAILED'),showCancel:false})}
   finally{wx.hideLoading();this.setData({syncing:false})}
 },
 async createWebPairCode(){
   if(this.data.syncing)return
   this.setData({syncing:true});wx.showLoading({title:'生成连接码',mask:true})
   try{
     await cloudSync.seed(storage.getCells(),storage.getAllRecords())
     const result=await cloudSync.createPairCode()
     this.setData({pairCode:result.code||'',pairExpireText:'10 分钟内在电脑网页版输入'})
   }catch(err){wx.showModal({title:'生成失败',content:String(err&&err.message||'PAIR_CODE_FAILED'),showCancel:false})}
   finally{wx.hideLoading();this.setData({syncing:false})}
 },
 copyPairCode(){if(this.data.pairCode)wx.setClipboardData({data:this.data.pairCode})},
 openFeedback(){wx.navigateTo({url:'/pages/feedback/feedback'})},
 writeAndShare(fileName,data){const path=`${wx.env.USER_DATA_PATH}/${fileName}`;wx.getFileSystemManager().writeFile({filePath:path,data,encoding:'utf8',success:()=>wx.showToast({title:'文件已生成',icon:'success'})})},
 exportCsv(){const r=storage.getAllRecords();if(!r.length)return wx.showToast({title:'暂无记录',icon:'none'});this.writeAndShare(`显微日记_${Date.now()}.csv`,buildCsv(r))},
 exportBackup(){this.writeAndShare(`显微日记备份_${Date.now()}.json`,JSON.stringify(backup(),null,2))},
 importBackup(){wx.showToast({title:'备份恢复功能保留中',icon:'none'})},
 clearDemo(){wx.showModal({title:'清除体验数据',content:'只删除示例数据，不影响你的真实记录。',success:r=>{if(r.confirm){storage.getCells().filter(c=>c.isDemo).forEach(c=>storage.removeCell(c.id));this.load()}}})},
 clearAll(){wx.showModal({title:'清空全部数据',content:'建议先导出备份。此操作也会同步删除云端文字记录；已上传的云端图片请先在对应记录里移除。',success:r=>{if(r.confirm){storage.clearAll();this.load()}}})}
})
