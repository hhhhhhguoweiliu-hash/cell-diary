const storage=require('../../utils/storage')
const fmt=require('../../utils/format')
const recordOperations=require('../../utils/record-operations')

function uniq(items){return [...new Set(items.filter(Boolean))]}
function groupKey(value){return value?value:'__ungrouped__'}
function groupLabel(value){return value||'未分组'}
function round1(value){return Math.round(Number(value||0)*10)/10}
function signed(value,suffix=''){const n=round1(value);return `${n>0?'+':''}${n}${suffix}`}

Page({
  data:{
    groupOptions:[],groupLabels:[],groupAIndex:0,groupBIndex:1,canCompare:false,
    left:null,right:null,diff:null
  },
  onShow(){this.load()},
  load(){
    const cells=storage.getCells().filter(c=>!c.archived)
    const allRecords=storage.getAllRecords().sort((a,b)=>b.createdAt-a.createdAt)
    const cellMap={};cells.forEach(c=>cellMap[c.id]=c)
    const records=allRecords.map(r=>{
      const cell=cellMap[r.cellId]||storage.getCell(r.cellId)||{}
      const group=(r.experimentGroup||cell.experimentGroup||'').trim()
      return Object.assign({},r,{groupKey:groupKey(group),groupLabel:groupLabel(group),displayCell:cell.alias||r.cellName||cell.name||'未命名细胞'})
    })
    const rawGroups=uniq(cells.map(c=>(c.experimentGroup||'').trim()).concat(records.map(r=>r.groupKey==='__ungrouped__'?'':r.groupLabel)))
    const hasUngrouped=cells.some(c=>!(c.experimentGroup||'').trim())||records.some(r=>r.groupKey==='__ungrouped__')
    const groupOptions=rawGroups.map(g=>({key:groupKey(g),label:g})).concat(hasUngrouped?[{key:'__ungrouped__',label:'未分组'}]:[])
    this._cells=cells;this._records=records;this._cellMap=cellMap
    let a=Math.min(this.data.groupAIndex,Math.max(0,groupOptions.length-1))
    let b=Math.min(this.data.groupBIndex,Math.max(0,groupOptions.length-1))
    if(groupOptions.length>1&&a===b)b=(a+1)%groupOptions.length
    this.setData({groupOptions,groupLabels:groupOptions.map(x=>x.label),groupAIndex:a,groupBIndex:b,canCompare:groupOptions.length>=2},()=>this.sync())
  },
  summarize(option){
    if(!option)return null
    const key=option.key
    const list=(this._records||[]).filter(r=>r.groupKey===key)
    const cellIds={}
    ;(this._cells||[]).forEach(c=>{if(groupKey((c.experimentGroup||'').trim())===key)cellIds[c.id]=true})
    list.forEach(r=>cellIds[r.cellId]=true)
    const latestByCell={}
    list.forEach(r=>{if(!latestByCell[r.cellId])latestByCell[r.cellId]=r})
    const latest=Object.values(latestByCell)
    const avgConfluence=latest.length?round1(latest.reduce((sum,r)=>sum+Number(r.confluence||0),0)/latest.length):null
    const tags={};const operations={};let images=0,favorites=0
    list.forEach(r=>{
      ;(Array.isArray(r.tags)?r.tags:[]).forEach(t=>{tags[t]=(tags[t]||0)+1})
      recordOperations.normalizeOperations(r).forEach(op=>{operations[op]=(operations[op]||0)+1})
      images+=(r.images||[]).length
      const meta=Array.isArray(r.imageMeta)?r.imageMeta:[]
      favorites+=meta.filter(x=>x&&x.favorite).length
    })
    const rank=obj=>Object.keys(obj).map(label=>({label,count:obj[label]})).sort((a,b)=>b.count-a.count||a.label.localeCompare(b.label)).slice(0,4)
    const photos=[]
    list.forEach(r=>(r.images||[]).forEach((src,index)=>{
      const meta=(Array.isArray(r.imageMeta)?r.imageMeta:[])[index]||{}
      photos.push({id:`${r.id}_${index}`,src,recordId:r.id,dateText:fmt.shortDate(r.createdAt),cellName:r.displayCell,isKey:!!r.isKey,favorite:!!meta.favorite,note:meta.note||''})
    }))
    return {
      key,label:option.label,cells:Object.keys(cellIds).length,records:list.length,keyCount:list.filter(r=>r.isKey).length,
      images,favorites,alerts:list.filter(r=>r.score!=='good'||r.contamination||r.detachment).length,
      avgConfluence,lastDate:list[0]?fmt.formatDate(list[0].createdAt):'暂无记录',tags:rank(tags),operations:rank(operations),
      photos:photos.slice(0,6),recent:list.slice(0,6).map(r=>Object.assign({},r,{dateText:fmt.shortDate(r.createdAt),imageCount:(r.images||[]).length,operationText:recordOperations.operationText(r)}))
    }
  },
  sync(){
    if(!this.data.canCompare){this.setData({left:null,right:null,diff:null});return}
    const left=this.summarize(this.data.groupOptions[this.data.groupAIndex])
    const right=this.summarize(this.data.groupOptions[this.data.groupBIndex])
    const diff={
      records:signed((right.records||0)-(left.records||0)),
      alerts:signed((right.alerts||0)-(left.alerts||0)),
      images:signed((right.images||0)-(left.images||0)),
      confluence:left.avgConfluence===null||right.avgConfluence===null?'—':signed(right.avgConfluence-left.avgConfluence,'%')
    }
    this.setData({left,right,diff})
  },
  onGroupAChange(e){
    const a=Number(e.detail.value);let b=this.data.groupBIndex
    if(this.data.groupOptions.length>1&&a===b)b=(a+1)%this.data.groupOptions.length
    this.setData({groupAIndex:a,groupBIndex:b},()=>this.sync())
  },
  onGroupBChange(e){
    const b=Number(e.detail.value);let a=this.data.groupAIndex
    if(this.data.groupOptions.length>1&&a===b)a=(b+1)%this.data.groupOptions.length
    this.setData({groupAIndex:a,groupBIndex:b},()=>this.sync())
  },
  swapGroups(){this.setData({groupAIndex:this.data.groupBIndex,groupBIndex:this.data.groupAIndex},()=>this.sync())},
  openRecord(e){wx.navigateTo({url:`/pages/detail/detail?id=${e.currentTarget.dataset.id}`})},
  previewGroupPhotos(e){
    const side=e.currentTarget.dataset.side
    const group=side==='left'?this.data.left:this.data.right
    if(!group||!group.photos.length)return
    wx.previewImage({showmenu:false,current:e.currentTarget.dataset.src,urls:group.photos.map(x=>x.src)})
  }
})
