'use strict'
const assert=require('node:assert/strict')
const memory=new Map(),notices=[]
global.wx={getStorageSync:k=>structuredClone(memory.get(k)),setStorageSync:(k,v)=>memory.set(k,structuredClone(v)),removeStorageSync:k=>memory.delete(k),
  showToast:x=>notices.push(x),showModal:x=>notices.push(x),setNavigationBarTitle:()=>{},navigateBack:()=>{},cloud:null}
global.getApp=()=>({globalData:{cloudAvailable:false}})
global.setTimeout=()=>0
const storage=require('../miniprogram/utils/storage')
const cell=storage.createCell({name:'Synthetic cell',passage:'4',nextActionType:'换液',nextActionDate:'2026-12-01'})
const record=storage.addObservation(cell.id,{passage:'4',condition:'自定义条件',confluence:40,operations:['换液'],images:['wxfile://original'],
  note:'original',tags:['custom-tag'],recordedAt:Date.now()-123456})
storage.updateRecord(record.id,{ai:{prediction:{summary:'preserved'}},imageMeta:[{note:'image note',favorite:true,cloudFileID:'cloud://synthetic'}],
  tiffFiles:[{id:'original-tiff',originalPath:'wxfile://source.tiff',previewPath:'wxfile://original'}],customFutureField:{keep:true}})
const before=storage.getRecord(record.id)
let definition
global.Page=x=>{definition=x}
require('../miniprogram/pages/add/add')
function page(){
  const p={...definition,data:structuredClone(definition.data)}
  p.setData=patch=>{for(const [key,value] of Object.entries(patch)){const parts=key.split('.');let ref=p.data;for(const part of parts.slice(0,-1))ref=ref[part];ref[parts.at(-1)]=value}}
  p.onLoad({recordId:record.id})
  return p
}
async function run(){
  const editing=page()
  assert.equal(editing.data.form.note,'original')
  assert.equal(editing.data.customConditionVisible,true)
  assert.equal(editing.data.recordTags.find(x=>x.label==='custom-tag').selected,true)
  editing.setOperation('传代')
  assert.equal(editing.data.form.passage,'4','correcting an old operation must not increment passage')
  editing.setData({'form.note':'补充遗漏的处理细节','form.confluence':65,'form.condition':''})
  editing.setData({customConditionVisible:false})
  await editing.save()
  const after=storage.getRecord(record.id)
  assert.equal(storage.getAllRecords().length,1)
  assert.equal(after.note,'补充遗漏的处理细节')
  assert.equal(after.condition,'','clearing a field does not re-inherit cell defaults')
  for(const field of ['id','cellId','createdAt','enteredAt','images','imageMeta','tiffFiles','ai','customFutureField'])assert.deepEqual(after[field],before[field],field)
  assert.equal(after.editCount,1)
  assert.equal(storage.getCell(cell.id).lastConfluence,65)
  assert.equal(storage.getCell(cell.id).nextActionDate,'2026-12-01','editing history must not cancel current reminder')
  await editing.save()
  assert.equal(storage.getRecord(record.id).editCount,1,'double tap is ignored')
  const cancelled=page();cancelled.setData({'form.note':'discarded'})
  assert.equal(storage.getRecord(record.id).note,after.note,'draft edits do not persist on their own')
  const stale=page()
  storage.updateRecord(record.id,{note:'newer edit'})
  stale.setData({'form.note':'stale edit'});await stale.save()
  assert.equal(storage.getRecord(record.id).note,'newer edit')
  assert.ok(notices.some(x=>x.title==='记录已有更新'))
  const current=storage.getRecord(record.id)
  assert.throws(()=>storage.editObservation(record.id,{...current,recordedAt:Date.now()+86400000},JSON.stringify(current)),/RECORD_TIME_IN_FUTURE/)
  storage.removeRecord(record.id)
  assert.throws(()=>storage.editObservation(record.id,current,JSON.stringify(current)),/RECORD_NOT_FOUND/)
  console.log('Record editing PASS: prefill, identity/assets/AI preservation, snapshot, unchanged timestamp, no duplicate, cancel, conflict, deletion, future time')
}
run().catch(error=>{console.error(error);process.exitCode=1})
