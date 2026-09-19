const cloudSync = require('./cloud-sync')
const recordOperations = require('./record-operations')
const CELLS_KEY = 'cell_diary_cells_v2'
const RECORDS_KEY = 'cell_diary_records_v2'
const MIGRATION_KEY = 'cell_diary_migrated_v2'
const LEGACY_KEY = 'cell_diary_records_v1'

function uid(prefix) { return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2,8)}` }
function cleanTags(items) { return [...new Set((Array.isArray(items)?items:[]).map(x=>String(x||'').trim()).filter(Boolean))].slice(0,8) }
function getCells() { return wx.getStorageSync(CELLS_KEY) || [] }
function saveCells(items) { wx.setStorageSync(CELLS_KEY, items) }
function getCell(id) { return getCells().find(x => x.id === id) }
function addCell(cell) { const items=getCells(); items.unshift(cell); saveCells(items); cloudSync.queueMutation({entity:'cell',op:'upsert',doc:cell}); return cell }
function updateCell(id, patch) { const items=getCells().map(x => x.id===id ? Object.assign({},x,patch,{updatedAt:Date.now()}) : x); saveCells(items); const cell=getCell(id); if(cell)cloudSync.queueMutation({entity:'cell',op:'upsert',doc:cell}); return cell }
function removeCell(id) { saveCells(getCells().filter(x => x.id!==id)); saveRecords(getAllRecords().filter(r => r.cellId!==id)); cloudSync.queueMutation({entity:'cell',op:'delete',id}) }
function archiveCell(id, archived=true) { return updateCell(id,{archived}) }

function getAllRecords() { return wx.getStorageSync(RECORDS_KEY) || [] }
function saveRecords(items) { wx.setStorageSync(RECORDS_KEY, items) }
function getRecords(cellId) { const list=getAllRecords(); return cellId ? list.filter(r=>r.cellId===cellId) : list }
function getRecord(id) { return getAllRecords().find(r=>r.id===id) }
function addRecord(record) { const items=getAllRecords(); items.unshift(record); saveRecords(items); cloudSync.queueMutation({entity:'record',op:'upsert',doc:record}); return record }
function updateRecord(id, patch) {
  const items=getAllRecords().map(r=>r.id===id?Object.assign({},r,patch,{updatedAt:Date.now()}):r)
  saveRecords(items)
  const record=getRecord(id);if(record)cloudSync.queueMutation({entity:'record',op:'upsert',doc:record})
  return record
}
function normalizeTiffFiles(items){
  return (Array.isArray(items)?items:[]).map(item=>({
    id:String(item&&item.id||''),name:String(item&&item.name||'TIFF'),size:Number(item&&item.size||0),originalPath:String(item&&item.originalPath||''),previewPath:String(item&&item.previewPath||''),
    width:Number(item&&item.width||0),height:Number(item&&item.height||0),pageCount:Math.max(1,Number(item&&item.pageCount||1)),bitsPerSample:String(item&&item.bitsPerSample||''),
    compression:Number(item&&item.compression||0),compressionText:String(item&&item.compressionText||''),samplesPerPixel:Number(item&&item.samplesPerPixel||0)
  })).filter(item=>item.originalPath||item.previewPath)
}
function normalizeImageMeta(record){
  const images=Array.isArray(record&&record.images)?record.images:[]
  const source=Array.isArray(record&&record.imageMeta)?record.imageMeta:[]
  const tiffFiles=normalizeTiffFiles(record&&record.tiffFiles)
  return images.map((src,index)=>{
    const item=source[index]||{}
    const cloudVariant=item.cloudVariant==='compressed'?'compressed':((item.cloudVariant==='direct'||item.cloudVariant==='original')?'direct':'')
    const sourceTiff=tiffFiles.find(x=>x.previewPath===src)||null
    return {src,favorite:!!item.favorite,note:String(item.note||'').trim(),cloudFileID:String(item.cloudFileID||''),cloudSize:Number(item.cloudSize||0),cloudUploadedAt:Number(item.cloudUploadedAt||0),cloudVariant,sourceType:sourceTiff?'tiff':'image',tiffFile:sourceTiff}
  })
}
function updateImageMeta(recordId,index,patch){
  const record=getRecord(recordId)
  if(!record) throw new Error('RECORD_NOT_FOUND')
  const meta=normalizeImageMeta(record)
  if(index<0||index>=meta.length) throw new Error('IMAGE_NOT_FOUND')
  const current=meta[index]
  meta[index]=Object.assign({},current,patch||{})
  return updateRecord(recordId,{imageMeta:meta.map(x=>({favorite:!!x.favorite,note:String(x.note||'').trim(),cloudFileID:String(x.cloudFileID||''),cloudSize:Number(x.cloudSize||0),cloudUploadedAt:Number(x.cloudUploadedAt||0),cloudVariant:x.cloudVariant==='compressed'?'compressed':(x.cloudVariant==='direct'?'direct':'')}))})
}
function removeRecord(id) { const record=getRecord(id); saveRecords(getAllRecords().filter(r => r.id!==id)); cloudSync.queueMutation({entity:'record',op:'delete',id}); if(record) refreshCellSnapshot(record.cellId) }

function createCell(form) {
  const now=Date.now()
  const cell={
    id:uid('cell'), name:(form.name||'').trim(), alias:(form.alias||'').trim(), passage:form.passage||'', vessel:form.vessel||'',
    condition:form.condition||'', medium:(form.medium||'').trim(), experimentGroup:(form.experimentGroup||'').trim(), startedAt:form.startedAt||'', nextActionType:form.nextActionType||'',
    nextActionDate:form.nextActionDate||'', note:(form.note||'').trim(), archived:false, lastConfluence:null, lastScore:'', lastRecordAt:0,
    acquisitionSource:String(form.acquisitionSource||''), acquisitionAt:form.acquisitionSource?now:0,
    createdAt:now, updatedAt:now
  }
  return addCell(cell)
}

function resolveObservationTime(value,now){
  if(value===undefined||value===null||value==='')return now
  const timestamp=Number(value)
  if(!Number.isFinite(timestamp)||timestamp<=0)throw new Error('INVALID_RECORD_TIME')
  if(timestamp>now)throw new Error('RECORD_TIME_IN_FUTURE')
  return timestamp
}

function addObservation(cellId, form) {
  const cell=getCell(cellId); if(!cell) throw new Error('CELL_NOT_FOUND')
  const now=Date.now()
  const recordedAt=resolveObservationTime(form.recordedAt,now)
  const images=Array.isArray(form.images)?form.images:[]
  const tiffFiles=normalizeTiffFiles(form.tiffFiles)
  const ai=form.ai&&typeof form.ai==='object'?JSON.parse(JSON.stringify(form.ai)):null
  const operations=recordOperations.normalizeOperations(form)
  const plating=recordOperations.hasOperation({operations},'铺板')?recordOperations.normalizePlating(form):null
  const record={
    id:uid('rec'), cellId, cellName:cell.name, passage:form.passage||cell.passage||'', condition:form.condition||cell.condition||'',
    experimentGroup:(form.experimentGroup||cell.experimentGroup||'').trim(), tags:cleanTags(form.tags), isKey:!!form.isKey,
    confluence:Number(form.confluence||0), morphology:form.morphology||'', medium:(form.medium||cell.medium||'').trim(),
    operation:operations[0]||recordOperations.NO_OPERATION, operations, plating,
    score:form.score||'good', contamination:!!form.contamination, detachment:!!form.detachment,
    images, tiffFiles, imageMeta:images.map(()=>({favorite:false,note:'',cloudFileID:'',cloudSize:0,cloudUploadedAt:0,cloudVariant:''})), note:(form.note||'').trim(), ai,
    nextActionType:form.nextActionType||'', nextActionDate:form.nextActionDate||'', createdAt:recordedAt, enteredAt:now, updatedAt:now
  }
  addRecord(record)
  const latest=getRecords(cellId).sort((a,b)=>b.createdAt-a.createdAt)[0]||null
  if(latest&&latest.id===record.id){
    updateCell(cellId,{
      passage:record.passage, condition:record.condition, medium:record.medium, experimentGroup:record.experimentGroup||cell.experimentGroup||'', lastConfluence:record.confluence,
      lastScore:record.score, lastRecordAt:recordedAt,
      nextActionType:record.nextActionType || cell.nextActionType || '', nextActionDate:record.nextActionDate || cell.nextActionDate || ''
    })
  }
  return record
}

function updateRecordTime(id,value){
  const record=getRecord(id);if(!record)throw new Error('RECORD_NOT_FOUND')
  const createdAt=resolveObservationTime(value,Date.now())
  const updated=updateRecord(id,{createdAt})
  refreshCellSnapshot(record.cellId)
  return updated
}

function editObservation(id,form,expectedSnapshot){
  const record=getRecord(id);if(!record)throw new Error('RECORD_NOT_FOUND')
  if(!expectedSnapshot||JSON.stringify(record)!==expectedSnapshot)throw new Error('RECORD_EDIT_CONFLICT')
  const createdAt=resolveObservationTime(form.recordedAt,Date.now())
  const confluence=Number(form.confluence)
  if(!Number.isFinite(confluence)||confluence<0||confluence>100)throw new Error('INVALID_CONFLUENCE')
  const operations=recordOperations.normalizeOperations(form)
  const patch={createdAt,confluence,operations,operation:operations[0],
    plating:recordOperations.hasOperation({operations},'铺板')?recordOperations.normalizePlating(form):null,
    tags:cleanTags(form.tags),isKey:!!form.isKey,contamination:!!form.contamination,detachment:!!form.detachment,
    score:['good','watch','bad'].includes(form.score)?form.score:record.score,
    editedAt:Date.now(),editCount:Number(record.editCount||0)+1}
  for(const key of ['passage','condition','experimentGroup','morphology','medium','note','nextActionType','nextActionDate'])patch[key]=String(form[key]??'').trim()
  // Cloud images and AI refer to image indices. Text edits preserve all assets,
  // record identity, original entry time, unknown fields and AI history.
  const updated=updateRecord(id,patch)
  refreshCellSnapshot(record.cellId)
  return updated
}

function refreshCellSnapshot(cellId) {
  const records=getRecords(cellId).sort((a,b)=>b.createdAt-a.createdAt); const latest=records[0]
  if(!latest) return updateCell(cellId,{lastConfluence:null,lastScore:'',lastRecordAt:0})
  return updateCell(cellId,{passage:latest.passage,condition:latest.condition,medium:latest.medium,experimentGroup:latest.experimentGroup||getCell(cellId).experimentGroup||'',lastConfluence:latest.confluence,lastScore:latest.score,lastRecordAt:latest.createdAt})
}

function buildBackup(){return {schemaVersion:3,app:'显微日记',version:require('../version.json').version,exportedAt:new Date().toISOString(),cells:getCells(),records:getAllRecords()}}
function restoreBackup(payload){
  if(!payload||!Array.isArray(payload.cells)||!Array.isArray(payload.records)) throw new Error('INVALID_BACKUP')
  saveCells(payload.cells);saveRecords(payload.records);wx.setStorageSync(MIGRATION_KEY,true)
  if(cloudSync.hasConsent())cloudSync.seed(payload.cells,payload.records).catch(err=>console.warn('Cloud seed skipped:',err&&err.message))
  return {cells:payload.cells.length,records:payload.records.length}
}
function freshness(value){return Math.max(0,Number(value&&value.updatedAt||0),Number(value&&value.createdAt||0))}
function mergeCloudSnapshot(payload){
  if(!payload||!Array.isArray(payload.cells)||!Array.isArray(payload.records))throw new Error('INVALID_CLOUD_SNAPSHOT')
  const localCells=getCells(),localRecords=getAllRecords(),cellMap=new Map(localCells.map(x=>[String(x.id),x])),recordMap=new Map(localRecords.map(x=>[String(x.id),x]))
  let cellsAdded=0,cellsUpdated=0,recordsAdded=0,recordsUpdated=0
  for(const raw of payload.cells){
    const id=String(raw&&raw.id||'');if(!id)continue
    const local=cellMap.get(id)
    if(!local){cellMap.set(id,Object.assign({},raw,{id}));cellsAdded++;continue}
    if(freshness(raw)>freshness(local)){cellMap.set(id,Object.assign({},local,raw,{id,acquisitionSource:local.acquisitionSource||'',acquisitionAt:local.acquisitionAt||0}));cellsUpdated++}
  }
  for(const raw of payload.records){
    const id=String(raw&&raw.id||'');if(!id)continue
    const local=recordMap.get(id)
    if(!local){recordMap.set(id,Object.assign({},raw,{id,images:[],tiffFiles:[],imageMeta:Array.isArray(raw.imageMeta)?raw.imageMeta:[]}));recordsAdded++;continue}
    if(freshness(raw)>freshness(local)){
      const localMeta=Array.isArray(local.imageMeta)?local.imageMeta:[],remoteMeta=Array.isArray(raw.imageMeta)?raw.imageMeta:[],count=Math.max(localMeta.length,remoteMeta.length),mergedMeta=[]
      for(let i=0;i<count;i++)mergedMeta.push(Object.assign({},localMeta[i]||{},remoteMeta[i]||{}))
      recordMap.set(id,Object.assign({},local,raw,{id,images:Array.isArray(local.images)?local.images:[],tiffFiles:Array.isArray(local.tiffFiles)?local.tiffFiles:[],imageMeta:mergedMeta}));recordsUpdated++
    }
  }
  const cells=[...cellMap.values()].sort((a,b)=>freshness(b)-freshness(a)),records=[...recordMap.values()].sort((a,b)=>Number(b.createdAt||0)-Number(a.createdAt||0))
  saveCells(cells);saveRecords(records);wx.setStorageSync(MIGRATION_KEY,true)
  return {cellsAdded,cellsUpdated,recordsAdded,recordsUpdated,cells:cells.length,records:records.length}
}

function migrateLegacy() {
  if (wx.getStorageSync(MIGRATION_KEY)) return
  const legacy=wx.getStorageSync(LEGACY_KEY) || []
  if (legacy.length && !getCells().length && !getAllRecords().length) {
    const grouped={}
    legacy.slice().reverse().forEach(r=>{
      const key=`${r.cellName||'未命名'}|${r.passage||''}|${r.condition||''}`
      if(!grouped[key]) grouped[key]=createCell({name:r.cellName||'未命名细胞',passage:r.passage||'',condition:r.condition||'',medium:r.medium||'',startedAt:''})
      const record=Object.assign({},r,{id:r.id||uid('rec'),cellId:grouped[key].id,cellName:grouped[key].name,updatedAt:r.updatedAt||r.createdAt||Date.now()})
      addRecord(record)
    })
    Object.values(grouped).forEach(c=>refreshCellSnapshot(c.id))
  }
  wx.setStorageSync(MIGRATION_KEY,true)
}
function ensureData() { if(!wx.getStorageSync(CELLS_KEY)) saveCells([]); if(!wx.getStorageSync(RECORDS_KEY)) saveRecords([]); migrateLegacy(); if(cloudSync.hasConsent())setTimeout(()=>cloudSync.flush().catch(()=>{}),1200) }
function clearAll() { wx.removeStorageSync(CELLS_KEY); wx.removeStorageSync(RECORDS_KEY); wx.removeStorageSync(MIGRATION_KEY); saveCells([]); saveRecords([]); wx.setStorageSync(MIGRATION_KEY,true); cloudSync.queueMutation({op:'clearAll'}) }

module.exports={ getCells,saveCells,getCell,createCell,updateCell,removeCell,archiveCell,getAllRecords,getRecords,getRecord,addObservation,editObservation,updateRecord,updateRecordTime,normalizeTiffFiles,normalizeImageMeta,updateImageMeta,removeRecord,buildBackup,restoreBackup,mergeCloudSnapshot,ensureData,clearAll }
