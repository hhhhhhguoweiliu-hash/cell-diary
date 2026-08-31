const assert=require('node:assert/strict')
const path=require('node:path')
const mini=(...parts)=>path.join(__dirname,'..','miniprogram',...parts)
const operations=require(mini('utils','record-operations'))

assert.deepEqual(operations.normalizeOperations({operation:'传代'}),['传代'])
assert.deepEqual(operations.normalizeOperations({operations:['无操作','传代','铺板','传代']}),['传代','铺板'])
assert.deepEqual(operations.normalizeOperations({operations:[]}),['无操作'])
assert.equal(operations.operationText({operations:['传代','铺板']}),'传代 → 铺板')
assert.equal(operations.hasOperation({operations:['换液','传代']},'传代'),true)
assert.equal(operations.hasOperation({operation:'换液'},'传代'),false)

assert.deepEqual(operations.buildWellLabels('6孔板'),['A1','A2','A3','B1','B2','B3'])
assert.equal(operations.buildWellLabels('96孔板').length,96)
assert.deepEqual(operations.buildWellLabels('培养皿'),[])

const plating=operations.normalizePlating({plating:{
  plateId:' 20260827-P01 ',plateFormat:'6孔板',wells:['a1','A1','b2'],seedingDensity:'2×10^5 / 孔',volume:'2 mL'
}})
assert.deepEqual(plating,{plateId:'20260827-P01',plateFormat:'6孔板',customPlateFormat:'',wells:['A1','B2'],seedingDensity:'2×10^5 / 孔',volume:'2 mL'})
assert.equal(operations.platingText({plating}),'孔板 20260827-P01 · 6孔板 · A1、B2')
assert.equal(operations.effectivePlateFormat({plateFormat:'其他',customPlateFormat:'384孔板'}),'384孔板')

const memory=new Map()
global.wx={
  cloud:null,
  getStorageSync:key=>memory.get(key),
  setStorageSync:(key,value)=>memory.set(key,value),
  removeStorageSync:key=>memory.delete(key)
}
global.getApp=()=>({globalData:{cloudAvailable:false}})
const nativeSetTimeout=global.setTimeout
global.setTimeout=()=>0
const storage=require(mini('utils','storage'))
const cell=storage.createCell({name:'ARPE-19',passage:'18',vessel:'6孔板',condition:'常氧',experimentGroup:'正常对照'})
const record=storage.addObservation(cell.id,{
  passage:'19',condition:'常氧',experimentGroup:'正常对照',confluence:70,morphology:'正常',medium:'DMEM/F12',
  operations:['传代','铺板'],plating:{plateId:'P-001',plateFormat:'6孔板',wells:['A1','A2'],seedingDensity:'2×10^5 / 孔',volume:'2 mL'},
  score:'good',images:[],note:''
})
global.setTimeout=nativeSetTimeout
assert.equal(record.operation,'传代')
assert.deepEqual(record.operations,['传代','铺板'])
assert.deepEqual(record.plating.wells,['A1','A2'])
assert.equal(storage.getCell(cell.id).passage,'19')
assert.equal(operations.operationText(record),'传代 → 铺板')
assert.equal(operations.platingText(record),'孔板 P-001 · 6孔板 · A1、A2')
assert.equal((memory.get('cell_diary_sync_pending_v2')||[]).some(item=>item.entity==='record'&&item.doc&&item.doc.id===record.id&&item.doc.operations.length===2),true)

let addPageDefinition=null
global.Page=definition=>{addPageDefinition=definition}
require(mini('pages','add','add'))
function setPath(target,path,value){
  const parts=path.split('.');let current=target
  parts.slice(0,-1).forEach(part=>{if(!current[part]||typeof current[part]!=='object')current[part]={};current=current[part]})
  current[parts[parts.length-1]]=value
}
const addPage=Object.assign({},addPageDefinition,{data:JSON.parse(JSON.stringify(addPageDefinition.data))})
addPage.setData=function(patch,callback){Object.keys(patch).forEach(key=>setPath(this.data,key,patch[key]));if(callback)callback()}
addPage.onLoad({cellId:cell.id})
addPage.setOperation('传代')
addPage.setOperation('铺板')
assert.deepEqual(addPage.data.form.operations,['传代','铺板'])
assert.equal(addPage.data.form.passage,'20')
assert.equal(addPage.data.operationSummary,'传代 → 铺板')
assert.equal(addPage.data.platingVisible,true)
addPage.onPlateFormatChange({detail:{value:0}})
addPage.toggleWell({currentTarget:{dataset:{well:'A1'}}})
assert.deepEqual(addPage.data.form.plating.wells,['A1'])
addPage.setOperation('传代')
assert.equal(addPage.data.form.passage,'19')
assert.deepEqual(addPage.data.form.operations,['铺板'])

console.log('[OK] mini-program record operation compatibility tests passed')
