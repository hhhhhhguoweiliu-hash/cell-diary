const storage=require('../../utils/storage')
const templateStore=require('../../utils/templates')
const cloudSync=require('../../utils/cloud-sync')
function escapeCsv(value){const s=String(value==null?'':value);return `"${s.replace(/"/g,'""')}"`}
function buildCsv(records){const headers=['时间','细胞档案ID','细胞名称','实验分组','标签','关键记录','汇合度','形态','操作','备注'];const rows=records.map(r=>[new Date(r.createdAt).toLocaleString(),r.cellId,r.cellName,r.experimentGroup||'',(r.tags||[]).join(' / '),r.isKey?'是':'否',r.confluence,r.morphology,r.operation,r.note]);return '\\uFEFF'+[headers,...rows].map(row=>row.map(escapeCsv).join(',')).join('\n')}
function backup(){const p=storage.buildBackup();p.templates=templateStore.getCustomTemplates();return p}
Page({
 data:{cellCount:0,recordCount:0,archived:[],templates:[],envId:'',cloudConfigured:false},
 onShow(){this.load()},
 load(){const cells=storage.getCells();const config=cloudSync.getConfig();this.setData({cellCount:cells.filter(c=>!c.archived).length,recordCount:storage.getAllRecords().length,archived:cells.filter(c=>c.archived),templates:templateStore.getCustomTemplates(),envId:config.envId||'',cloudConfigured:!!config.envId})},
 openFeedback(){wx.navigateTo({url:'/pages/feedback/feedback'})},
 writeAndShare(fileName,data){const path=`${wx.env.USER_DATA_PATH}/${fileName}`;wx.getFileSystemManager().writeFile({filePath:path,data,encoding:'utf8',success:()=>wx.showToast({title:'文件已生成',icon:'success'})})},
 exportCsv(){const r=storage.getAllRecords();if(!r.length)return wx.showToast({title:'暂无记录',icon:'none'});this.writeAndShare(`细胞日记本_${Date.now()}.csv`,buildCsv(r))},
 exportBackup(){this.writeAndShare(`细胞日记本备份_${Date.now()}.json`,JSON.stringify(backup(),null,2))},
 importBackup(){wx.showToast({title:'备份恢复功能保留中',icon:'none'})},
 clearDemo(){wx.showModal({title:'清除体验数据',content:'只删除示例数据，不影响你的真实记录。',success:r=>{if(r.confirm){storage.getCells().filter(c=>c.isDemo).forEach(c=>storage.removeCell(c.id));this.load()}}})},
 clearAll(){wx.showModal({title:'清空全部数据',content:'建议先导出备份。',success:r=>{if(r.confirm){storage.clearAll();this.load()}}})}
})
