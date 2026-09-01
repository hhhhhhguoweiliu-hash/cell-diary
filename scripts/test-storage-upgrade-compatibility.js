const assert=require('node:assert/strict')
const path=require('node:path')
const mini=(...parts)=>path.join(__dirname,'..','miniprogram',...parts)

const store=new Map()
const clone=value=>value===undefined?undefined:JSON.parse(JSON.stringify(value))

global.wx={
  cloud:null,
  getStorageSync(key){return clone(store.get(key))},
  setStorageSync(key,value){store.set(key,clone(value))},
  removeStorageSync(key){store.delete(key)},
  getStorageInfoSync(){return {keys:[...store.keys()]}},
  removeSavedFile(){},
}
const realSetTimeout=global.setTimeout
global.setTimeout=()=>0

const storage=require(mini('utils','storage'))
const recordOperations=require(mini('utils','record-operations'))
const templates=require(mini('utils','templates'))

function reset(){store.clear()}

// 1) Ordinary app upgrade must keep existing v2 data intact.
reset()
const existingCells=[{id:'cell_existing',name:'ARPE-19',passage:'P3',customFutureField:{keep:true},createdAt:100,updatedAt:100}]
const existingRecords=[{id:'rec_existing',cellId:'cell_existing',cellName:'ARPE-19',operation:'换液',images:['wxfile://saved-a.jpg'],customFutureField:'keep-me',createdAt:200,updatedAt:200}]
wx.setStorageSync('cell_diary_cells_v2',existingCells)
wx.setStorageSync('cell_diary_records_v2',existingRecords)
storage.ensureData()
assert.deepEqual(storage.getCells(),existingCells,'existing v2 Cell data must survive ensureData')
assert.deepEqual(storage.getAllRecords(),existingRecords,'existing v2 Record data must survive ensureData')

// 2) Old v1 single-table data must still migrate when v2 stores are empty.
reset()
wx.setStorageSync('cell_diary_records_v1',[{id:'legacy_1',cellName:'HEK293T',passage:'3',condition:'常氧',medium:'DMEM',operation:'换液',confluence:65,createdAt:300}])
storage.ensureData()
assert.equal(storage.getCells().length,1,'legacy v1 record should create one Cell')
assert.equal(storage.getAllRecords().length,1,'legacy v1 record should migrate to one Record')
assert.equal(storage.getAllRecords()[0].id,'legacy_1','legacy record id should be preserved')

// 3) New multi-operation code must remain compatible with the old single operation field.
assert.deepEqual(recordOperations.normalizeOperations({operation:'传代'}),['传代'])
assert.equal(recordOperations.operationText({operation:'传代'}),'传代')
assert.deepEqual(recordOperations.normalizeOperations({operations:['换液','铺板'],operation:'换液'}),['换液','铺板'])

// 4) Old image records without imageMeta must remain readable and non-destructive.
const oldImageRecord={id:'old_image',images:['wxfile://one.jpg','wxfile://two.jpg']}
const normalized=storage.normalizeImageMeta(oldImageRecord)
assert.equal(normalized.length,2)
assert.equal(normalized[0].src,'wxfile://one.jpg')
assert.equal(normalized[0].favorite,false)
assert.equal(normalized[0].note,'')
assert.equal(normalized[0].cloudFileID,'')

// 5) JSON restore must preserve additive/unknown fields instead of narrowing the schema.
reset()
const backup={
  schemaVersion:99,
  cells:[{id:'cell_restore',name:'RPE',futureCellField:'future',createdAt:10,updatedAt:10}],
  records:[{id:'rec_restore',cellId:'cell_restore',cellName:'RPE',operation:'观察/拍照',futureRecordField:{v:1},createdAt:20,updatedAt:20}],
}
storage.restoreBackup(backup)
assert.equal(storage.getCell('cell_restore').futureCellField,'future')
assert.deepEqual(storage.getRecord('rec_restore').futureRecordField,{v:1})

// 6) Custom templates continue to round-trip independently of Cell/Record schema changes.
templates.importCustomTemplates([{id:'tpl_old',name:'ARPE-19',label:'旧模板',condition:'常氧'}])
assert.equal(templates.getCustomTemplates().length,1)
assert.equal(templates.getCustomTemplates()[0].id,'tpl_old')

// 7) Backup schema is additive and retains the current Cell/Record payloads.
const built=storage.buildBackup()
assert.equal(built.schemaVersion,3)
assert.equal(built.cells[0].futureCellField,'future')
assert.deepEqual(built.records[0].futureRecordField,{v:1})

// 8) Backdated observations must sort by the user-selected experimental time without rewinding the current Cell snapshot.
reset()
const cell=storage.createCell({name:'ARPE-19',passage:'20',condition:'常氧',medium:'DMEM/F12'})
const now=Date.now()
const latestAt=now-60*60*1000
const olderAt=now-24*60*60*1000
const latest=storage.addObservation(cell.id,{recordedAt:latestAt,passage:'21',condition:'常氧',medium:'DMEM/F12',confluence:80,morphology:'正常',operation:'换液',score:'good'})
const older=storage.addObservation(cell.id,{recordedAt:olderAt,passage:'20',condition:'常氧',medium:'DMEM/F12',confluence:45,morphology:'圆缩',operation:'观察/拍照',score:'watch'})
assert.equal(latest.createdAt,latestAt,'selected observation time must become the timeline timestamp')
assert.equal(older.createdAt,olderAt,'backdated observation time must be preserved')
assert.ok(older.enteredAt>=older.createdAt,'actual entry time should be retained separately for provenance')
const sorted=storage.getRecords(cell.id).sort((a,b)=>b.createdAt-a.createdAt)
assert.equal(sorted[0].id,latest.id,'backdated record must appear at its true place in the timeline')
const currentCell=storage.getCell(cell.id)
assert.equal(currentCell.lastRecordAt,latestAt,'backdating must not rewind current Cell lastRecordAt')
assert.equal(currentCell.lastConfluence,80,'backdating must not overwrite the current Cell snapshot with older state')
assert.equal(currentCell.passage,'21','backdating must not rewind the current passage snapshot')
assert.throws(()=>storage.addObservation(cell.id,{recordedAt:Date.now()+60000,operation:'无操作'}),/RECORD_TIME_IN_FUTURE/,'future observation timestamps must be rejected')

// 9) Editing a saved record time must reorder the timeline and recompute the current Cell snapshot without changing entry provenance.
const originalEnteredAt=older.enteredAt
const promotedAt=now-30*60*1000
const promoted=storage.updateRecordTime(older.id,promotedAt)
assert.equal(promoted.createdAt,promotedAt,'editing a saved record must update its experimental timestamp')
assert.equal(promoted.enteredAt,originalEnteredAt,'editing experimental time must preserve actual entry time')
assert.equal(storage.getRecords(cell.id).sort((a,b)=>b.createdAt-a.createdAt)[0].id,older.id,'edited record must move to its new timeline position')
let editedCell=storage.getCell(cell.id)
assert.equal(editedCell.lastRecordAt,promotedAt,'Cell snapshot must follow the new latest record after editing time')
assert.equal(editedCell.lastConfluence,45,'Cell snapshot must recompute from the new latest record')
assert.equal(editedCell.passage,'20','Cell passage snapshot must recompute from the new latest record')
storage.updateRecordTime(older.id,olderAt)
editedCell=storage.getCell(cell.id)
assert.equal(editedCell.lastRecordAt,latestAt,'moving the record back must restore the true latest snapshot')
assert.equal(editedCell.lastConfluence,80,'moving the record back must restore the previous current state')
assert.equal(editedCell.passage,'21','moving the record back must restore the latest passage')
assert.throws(()=>storage.updateRecordTime(older.id,Date.now()+60000),/RECORD_TIME_IN_FUTURE/,'editing a saved record into the future must be rejected')

// 10) TIFF originals are additive local-only record data; their generated preview remains an ordinary timeline image.
reset()
const tiffCell=storage.createCell({name:'ARPE-19',passage:'30',condition:'常氧'})
const tiffRecord=storage.addObservation(tiffCell.id,{operation:'观察/拍照',images:['wxfile://preview.png'],tiffFiles:[{id:'tiff_1',name:'raw.tif',size:1234,originalPath:'wxfile://raw.tif',previewPath:'wxfile://preview.png',width:512,height:512,pageCount:3,bitsPerSample:'16',compression:5,compressionText:'LZW'}]})
assert.equal(tiffRecord.tiffFiles[0].originalPath,'wxfile://raw.tif')
const tiffMeta=storage.normalizeImageMeta(tiffRecord)
assert.equal(tiffMeta[0].sourceType,'tiff')
assert.equal(tiffMeta[0].tiffFile.pageCount,3)

global.setTimeout=realSetTimeout
console.log('[OK] storage compatibility: v2 retention, v1 migration, old operations/images, backup restore, editable observation time and saved-time reordering')
