const storage=require('../../utils/storage')
const fmt=require('../../utils/format')
const scoreText={good:'良好',watch:'观察',bad:'异常'}

function uniq(items){return [...new Set(items.filter(Boolean))]}
function groupKey(value){return value?value:'__ungrouped__'}
function groupLabel(value){return value||'未分组'}

Page({
  data:{
    stats:{cells:0,records:0,filtered:0,key:0,images:0,alerts:0},
    selectedGroup:'',selectedTag:'',keyOnly:false,imagesOnly:false,hasActiveFilter:false,
    groupOptions:[],tagOptions:[],groupSummary:[],filteredRecords:[],filteredPhotos:[]
  },
  onShow(){this.load()},
  load(){
    const cells=storage.getCells().filter(c=>!c.archived)
    const cellMap={};cells.forEach(c=>cellMap[c.id]=c)
    const records=storage.getAllRecords().sort((a,b)=>b.createdAt-a.createdAt).map(r=>{
      const cell=cellMap[r.cellId]||storage.getCell(r.cellId)||{}
      const group=(r.experimentGroup||cell.experimentGroup||'').trim()
      const tags=uniq((Array.isArray(r.tags)?r.tags:[]).map(x=>String(x||'').trim()))
      return Object.assign({},r,{
        experimentGroup:group,
        groupKey:groupKey(group),
        groupLabel:groupLabel(group),
        tags,
        isKey:!!r.isKey,
        displayCell:cell.alias||r.cellName||cell.name||'未命名细胞',
        imageCount:(r.images||[]).length,
        dateText:fmt.formatDate(r.createdAt),
        dateTimeText:fmt.formatDateTime(r.createdAt),
        scoreText:scoreText[r.score]||'未评级'
      })
    })
    const groups=uniq(cells.map(c=>(c.experimentGroup||'').trim()).concat(records.map(r=>r.experimentGroup)))
    const hasUngrouped=cells.some(c=>!(c.experimentGroup||'').trim())||records.some(r=>!r.experimentGroup)
    const tags=uniq(records.reduce((all,r)=>all.concat(r.tags),[]))
    let selectedGroup=this.data.selectedGroup
    let selectedTag=this.data.selectedTag
    const validGroupKeys=groups.map(groupKey);if(hasUngrouped)validGroupKeys.push('__ungrouped__')
    if(selectedGroup&&validGroupKeys.indexOf(selectedGroup)<0)selectedGroup=''
    if(selectedTag&&tags.indexOf(selectedTag)<0)selectedTag=''
    this._cells=cells;this._records=records
    this.setData({
      selectedGroup,selectedTag,
      groupOptions:[{value:'',label:'全部分组'}].concat(groups.map(g=>({value:groupKey(g),label:g}))).concat(hasUngrouped?[{value:'__ungrouped__',label:'未分组'}]:[]),
      tagOptions:[{value:'',label:'全部标签'}].concat(tags.map(t=>({value:t,label:t})))
    })
    this.applyFilters()
  },
  applyFilters(){
    let list=(this._records||[]).slice()
    if(this.data.selectedGroup)list=list.filter(r=>r.groupKey===this.data.selectedGroup)
    if(this.data.selectedTag)list=list.filter(r=>r.tags.indexOf(this.data.selectedTag)>=0)
    if(this.data.keyOnly)list=list.filter(r=>r.isKey)
    if(this.data.imagesOnly)list=list.filter(r=>r.imageCount>0)

    const groupMap={}
    list.forEach(r=>{
      const key=r.groupKey
      if(!groupMap[key])groupMap[key]={key,label:r.groupLabel,cellIds:{},records:0,keyCount:0,imageCount:0,alerts:0,lastAt:0}
      const g=groupMap[key];g.cellIds[r.cellId]=true;g.records+=1;g.keyCount+=r.isKey?1:0;g.imageCount+=r.imageCount
      if(r.score!=='good'||r.contamination||r.detachment)g.alerts+=1
      if(r.createdAt>g.lastAt)g.lastAt=r.createdAt
    })
    const groupSummary=Object.values(groupMap).map(g=>({
      key:g.key,label:g.label,cells:Object.keys(g.cellIds).length,records:g.records,keyCount:g.keyCount,imageCount:g.imageCount,alerts:g.alerts,lastDate:g.lastAt?fmt.formatDate(g.lastAt):'-'
    })).sort((a,b)=>b.records-a.records)

    const photos=[]
    list.forEach(r=>(r.images||[]).forEach((src,index)=>photos.push({id:`${r.id}_${index}`,src,recordId:r.id,dateText:r.dateText,cellName:r.displayCell,groupLabel:r.groupLabel,isKey:r.isKey})))
    const filteredPhotos=photos.slice(0,24)
    const filteredRecords=list.slice(0,40)
    const stats={
      cells:(this._cells||[]).length,
      records:(this._records||[]).length,
      filtered:list.length,
      key:list.filter(r=>r.isKey).length,
      images:photos.length,
      alerts:list.filter(r=>r.score!=='good'||r.contamination||r.detachment).length
    }
    this.setData({
      stats,groupSummary,filteredPhotos,filteredRecords,
      hasActiveFilter:!!(this.data.selectedGroup||this.data.selectedTag||this.data.keyOnly||this.data.imagesOnly),
      groupOptions:this.data.groupOptions.map(x=>Object.assign({},x,{selected:x.value===this.data.selectedGroup})),
      tagOptions:this.data.tagOptions.map(x=>Object.assign({},x,{selected:x.value===this.data.selectedTag}))
    })
  },
  selectGroup(e){this.setData({selectedGroup:e.currentTarget.dataset.value||''});this.applyFilters()},
  selectTag(e){this.setData({selectedTag:e.currentTarget.dataset.value||''});this.applyFilters()},
  selectSummaryGroup(e){this.setData({selectedGroup:e.currentTarget.dataset.value||''});this.applyFilters()},
  toggleKey(){this.setData({keyOnly:!this.data.keyOnly});this.applyFilters()},
  toggleImages(){this.setData({imagesOnly:!this.data.imagesOnly});this.applyFilters()},
  clearFilters(){this.setData({selectedGroup:'',selectedTag:'',keyOnly:false,imagesOnly:false});this.applyFilters()},
  openRecord(e){wx.navigateTo({url:`/pages/detail/detail?id=${e.currentTarget.dataset.id}`})},
  previewPhoto(e){const urls=this.data.filteredPhotos.map(x=>x.src);if(urls.length)wx.previewImage({current:e.currentTarget.dataset.src,urls})}
})
