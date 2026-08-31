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

global.setTimeout=realSetTimeout
console.log('[OK] storage upgrade compatibility: v2 retention, v1 migration, old operations/images, backup restore, templates')
