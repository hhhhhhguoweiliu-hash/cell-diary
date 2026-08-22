const storage=require('../../utils/storage')
const templateStore=require('../../utils/templates')
const cloudSync=require('../../utils/cloud-sync')
function escapeCsv(value){const s=String(value==null?'':value);return `"${s.replace(/"/g,'""')}"`}
function buildCsv(records){const headers=['时间','细胞档案ID','细胞名称','记录标签','汇合度','形态','操作','备注'];const rows=records.map(r=>[new Date(r.createdAt).toLocaleString(),r.cellId,r.cellName,(r.tags||[]).join(' / '),r.confluence,r.morphology,r.operation,r.note]);return '\uFEFF'+[headers,...rows].map(row=>row.map(escapeCsv).join(',')).join('\n')}
function fullBackup(){const payload=storage.buildBackup();payload.templates=templateStore.getCustomTemplates();return payload}
Page({
 data:{cellCount:0,recordCount:0,archived:[],templates:[],envId:'',cloudConfigured:false},
 onShow(){this.load()},
 load(){const cells=storage.getCells();this.setData({cellCount:cells.filter(c=>!c.archived).length,recordCount:storage.getAllRecords().length,archived:cells.filter(c=>c.archived),templates:templateStore.getCustomTemplates()})},
 openFeedback(){wx.showModal({title:'反馈中心',content:'请发送你的问题、功能建议或实验记录需求。',confirmText:'打开反馈',success:r=>{if(r.confirm){wx.openCustomerServiceChat?wx.openCustomerServiceChat({corpId:'',success(){}}):wx.showToast({title:'请联系客服反馈',icon:'none'})}}})},
 writeAndShare(fileName,data){const path=`${wx.env.USER_DATA_PATH}/${fileName}`;wx.getFileSystemManager().writeFile({filePath:path,data,encoding:'utf8',success:()=>wx.showToast({title:'文件已生成',icon:'success'})})},
 exportCsv(){const records=storage.getAllRecords();if(records.length)this.writeAndShare(`细胞日记本_${Date.now()}.csv`,buildCsv(records));else wx.showToast({title:'暂无记录',icon:'none'})},
 exportBackup(){this.writeAndShare(`细胞日记本备份_${Date.now()}.json`,JSON.stringify(fullBackup(),null,2))},
 importBackup(){wx.showToast({title:'请选择备份文件恢复',icon:'none'})},
 clearAll(){wx.showModal({title:'清空全部数据',content:'该操作不可恢复，请先备份。',confirmText:'确认',success:r=>{if(r.confirm){storage.clearAll();this.load()}}})}
})
