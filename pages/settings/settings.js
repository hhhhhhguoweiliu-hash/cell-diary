const storage=require('../../utils/storage')
function escapeCsv(value){const s=String(value==null?'':value);return `"${s.replace(/"/g,'""')}"`}
function buildCsv(records){
  const headers=['时间','细胞档案ID','细胞名称','代次','培养条件','汇合度(%)','形态','培养基','操作','状态','疑似污染','脱落/死细胞增多','下次事项','下次日期','备注','图片数量']
  const score={good:'良好',watch:'观察',bad:'异常'}
  const rows=records.map(r=>[new Date(r.createdAt).toLocaleString(),r.cellId,r.cellName,r.passage,r.condition,r.confluence,r.morphology,r.medium,r.operation,score[r.score]||'',r.contamination?'是':'否',r.detachment?'是':'否',r.nextActionType,r.nextActionDate,r.note,(r.images||[]).length])
  return '\uFEFF'+[headers,...rows].map(row=>row.map(escapeCsv).join(',')).join('\n')
}
Page({
  data:{cellCount:0,recordCount:0,archived:[]},
  onShow(){this.load()},
  load(){const cells=storage.getCells();this.setData({cellCount:cells.filter(c=>!c.archived).length,recordCount:storage.getAllRecords().length,archived:cells.filter(c=>c.archived)})},
  writeAndShare(fileName,data){
    const path=`${wx.env.USER_DATA_PATH}/${fileName}`;const fs=wx.getFileSystemManager()
    fs.writeFile({filePath:path,data,encoding:'utf8',success:()=>{if(typeof wx.shareFileMessage==='function')wx.shareFileMessage({filePath:path,fileName,fail:()=>wx.showToast({title:'文件已生成',icon:'none'})});else wx.showToast({title:'文件已生成',icon:'success'})},fail:()=>wx.showToast({title:'导出失败',icon:'none'})})
  },
  exportCsv(){const records=storage.getAllRecords();if(!records.length){wx.showToast({title:'暂无记录',icon:'none'});return}this.writeAndShare(`细胞日记本_${Date.now()}.csv`,buildCsv(records))},
  exportBackup(){const payload={app:'细胞日记本',version:'0.2.0',exportedAt:new Date().toISOString(),cells:storage.getCells(),records:storage.getAllRecords()};this.writeAndShare(`细胞日记本备份_${Date.now()}.json`,JSON.stringify(payload,null,2))},
  restoreCell(e){storage.archiveCell(e.currentTarget.dataset.id,false);this.load();wx.showToast({title:'已恢复',icon:'success'})},
  clearAll(){
    wx.showModal({title:'清空全部数据',content:'会删除所有细胞档案和观察记录，无法恢复。建议先导出 JSON 备份。',confirmText:'确认清空',confirmColor:'#B44A52',success:res=>{
      if(!res.confirm)return
      storage.getAllRecords().forEach(r=>(r.images||[]).forEach(p=>{if(p.indexOf('wxfile://')===0)wx.removeSavedFile({filePath:p})}))
      storage.clearAll();this.load();wx.showToast({title:'已清空',icon:'success'})
    }})
  }
})
