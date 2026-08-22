const CELLS_KEY = 'cell_diary_cells_v2'
const RECORDS_KEY = 'cell_diary_records_v2'
const MIGRATION_KEY = 'cell_diary_migrated_v2'
const LEGACY_KEY = 'cell_diary_records_v1'

function uid(prefix) { return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2,8)}` }
function cleanTags(items) { return [...new Set((Array.isArray(items)?items:[]).map(x=>String(x||'').trim()).filter(Boolean))].slice(0,8) }
function getCells() { return wx.getStorageSync(CELLS_KEY) || [] }
function saveCells(items) { wx.setStorageSync(CELLS_KEY, items) }
function getCell(id) { return getCells().find(x => x.id === id) }
function addCell(cell) { const items=getCells(); items.unshift(cell); saveCells(items); return cell }
function updateCell(id, patch) { const items=getCells().map(x => x.id===id ? Object.assign({},x,patch,{updatedAt:Date.now()}) : x); saveCells(items); return getCell(id) }
function removeCell(id) { saveCells(getCells().filter(x => x.id!==id)); saveRecords(getAllRecords().filter(r => r.cellId!==id)) }
function archiveCell(id, archived=true) { return updateCell(id,{archived}) }

function getAllRecords() { return wx.getStorageSync(RECORDS_KEY) || [] }
function saveRecords(items) { wx.setStorageSync(RECORDS_KEY, items) }
function getRecords(cellId) { const list=getAllRecords(); return cellId ? list.filter(r=>r.cellId===cellId) : list }
function getRecord(id) { return getAllRecords().find(r=>r.id===id) }
function addRecord(record) { const items=getAllRecords(); items.unshift(record); saveRecords(items); return record }
function updateRecord(id, patch) {
  const items=getAllRecords().map(r=>r.id===id?Object.assign({},r,patch,{updatedAt:Date.now()}):r)
  saveRecords(items)
  return getRecord(id)
}
function normalizeImageMeta(record){
  const images=Array.isArray(record&&record.images)?record.images:[]
  const source=Array.isArray(record&&record.imageMeta)?record.imageMeta:[]
  return images.map((src,index)=>{
    const item=source[index]||{}
    return {src,favorite:!!item.favorite,note:String(item.note||'').trim()}
  })
}
function updateImageMeta(recordId,index,patch){
  const record=getRecord(recordId)
  if(!record) throw new Error('RECORD_NOT_FOUND')
  const meta=normalizeImageMeta(record)
  if(index<0||index>=meta.length) throw new Error('IMAGE_NOT_FOUND')
  const current=meta[index]
  meta[index]={favorite:patch&&Object.prototype.hasOwnProperty.call(patch,'favorite')?!!patch.favorite:current.favorite,note:patch&&Object.prototype.hasOwnProperty.call(patch,'note')?String(patch.note||'').trim():current.note}
  return updateRecord(recordId,{imageMeta:meta.map(x=>({favorite:x.favorite,note:x.note}))})
}
function removeRecord(id) { const record=getRecord(id); saveRecords(getAllRecords().filter(r=>r.id!==id)); if(record) refreshCellSnapshot(record.cellId) }

function createCell(form) {
  const now=Date.now()
  const cell={
    id:uid('cell'), name:(form.name||'').trim(), alias:(form.alias||'').trim(), passage:form.passage||'', vessel:form.vessel||'',
    condition:form.condition||'', medium:(form.medium||'').trim(), experimentGroup:(form.experimentGroup||'').trim(), startedAt:form.startedAt||'', nextActionType:form.nextActionType||'',
    nextActionDate:form.nextActionDate||'', note:(form.note||'').trim(), archived:false, lastConfluence:null, lastScore:'', lastRecordAt:0,
    createdAt:now, updatedAt:now
  }
  return addCell(cell)
}

function addObservation(cellId, form) {
  const cell=getCell(cellId); if(!cell) throw new Error('CELL_NOT_FOUND')
  const now=Date.now()
  const images=Array.isArray(form.images)?form.images:[]
  const ai=form.ai&&typeof form.ai==='object'?JSON.parse(JSON.stringify(form.ai)):null
  const record={
    id:uid('rec'), cellId, cellName:cell.name, passage:form.passage||cell.passage||'', condition:form.condition||cell.condition||'',
    experimentGroup:(form.experimentGroup||cell.experimentGroup||'').trim(), tags:cleanTags(form.tags), isKey:!!form.isKey,
    confluence:Number(form.confluence||0), morphology:form.morphology||'', medium:(form.medium||cell.medium||'').trim(),
    operation:form.operation||'无操作', score:form.score||'good', contamination:!!form.contamination, detachment:!!form.detachment,
    images, imageMeta:images.map(()=>({favorite:false,note:''})), note:(form.note||'').trim(), ai,
    nextActionType:form.nextActionType||'', nextActionDate:form.nextActionDate||'', createdAt:now
  }
  addRecord(record)
  updateCell(cellId,{
    passage:record.passage, condition:record.condition, medium:record.medium, experimentGroup:record.experimentGroup||cell.experimentGroup||'', lastConfluence:record.confluence,
    lastScore:record.score, lastRecordAt:now,
    nextActionType:record.nextActionType || cell.nextActionType || '', nextActionDate:record.nextActionDate || cell.nextActionDate || ''
  })
  return record
}

function refreshCellSnapshot(cellId) {
  const records=getRecords(cellId).sort((a,b)=>b.createdAt-a.createdAt); const latest=records[0]
  if(!latest) return updateCell(cellId,{lastConfluence:null,lastScore:'',lastRecordAt:0})
  return updateCell(cellId,{passage:latest.passage,condition:latest.condition,medium:latest.medium,experimentGroup:latest.experimentGroup||getCell(cellId).experimentGroup||'',lastConfluence:latest.confluence,lastScore:latest.score,lastRecordAt:latest.createdAt})
}

function buildBackup(){
  return {schemaVersion:1,app:'细胞日记本',version:'1.1.0-beta',exportedAt:new Date().toISOString(),cells:getCells(),records:getAllRecords()}
}
function restoreBackup(payload){
  if(!payload||!Array.isArray(payload.cells)||!Array.isArray(payload.records)) throw new Error('INVALID_BACKUP')
  saveCells(payload.cells)
  saveRecords(payload.records)
  wx.setStorageSync(MIGRATION_KEY,true)
  return {cells:payload.cells.length,records:payload.records.length}
}

function migrateLegacy() {
  if (wx.getStorageSync(MIGRATION_KEY)) return
  const legacy=wx.getStorageSync(LEGACY_KEY) || []
  if (legacy.length && !getCells().length && !getAllRecords().length) {
    const grouped={}
    legacy.slice().reverse().forEach(r=>{
      const key=`${r.cellName||'未命名'}|${r.passage||''}|${r.condition||''}`
      if(!grouped[key]) grouped[key]=createCell({name:r.cellName||'未命名细胞',passage:r.passage||'',condition:r.condition||'',medium:r.medium||'',startedAt:''})
      const record=Object.assign({},r,{id:r.id||uid('rec'),cellId:grouped[key].id,cellName:grouped[key].name})
      addRecord(record)
    })
    Object.values(grouped).forEach(c=>refreshCellSnapshot(c.id))
  }
  wx.setStorageSync(MIGRATION_KEY,true)
}
function ensureData() { if(!wx.getStorageSync(CELLS_KEY)) saveCells([]); if(!wx.getStorageSync(RECORDS_KEY)) saveRecords([]); migrateLegacy() }
function clearAll() { wx.removeStorageSync(CELLS_KEY); wx.removeStorageSync(RECORDS_KEY); wx.removeStorageSync(MIGRATION_KEY); saveCells([]); saveRecords([]); wx.setStorageSync(MIGRATION_KEY,true) }

module.exports={ getCells,saveCells,getCell,createCell,updateCell,removeCell,archiveCell,getAllRecords,getRecords,getRecord,addObservation,updateRecord,normalizeImageMeta,updateImageMeta,removeRecord,buildBackup,restoreBackup,ensureData,clearAll }
