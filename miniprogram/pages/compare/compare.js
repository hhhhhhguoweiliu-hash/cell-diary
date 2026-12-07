const storage=require('../../utils/storage')
const fmt=require('../../utils/format')
const recordOperations=require('../../utils/record-operations')
Page({
  data:{cellId:'',cell:null,records:[],labels:[],leftIndex:0,rightIndex:0,left:null,right:null,delta:0,deltaText:'0'},
  onLoad(options){this.setData({cellId:options.cellId||''});this.load()},
  load(){
    const cell=storage.getCell(this.data.cellId)
    const records=storage.getRecords(this.data.cellId).filter(r=>r.images&&r.images.length).sort((a,b)=>a.createdAt-b.createdAt).map(r=>Object.assign({},r,{dateText:fmt.formatDateTime(r.createdAt),operationText:recordOperations.operationText(r)}))
    const labels=records.map(r=>`${fmt.shortDate(r.createdAt)} · ${r.confluence}% · ${r.operationText}`)
    const rightIndex=Math.max(0,records.length-1)
    this.setData({cell,records,labels,leftIndex:0,rightIndex},()=>this.sync())
  },
  leftChange(e){this.setData({leftIndex:Number(e.detail.value)},()=>this.sync())},
  rightChange(e){this.setData({rightIndex:Number(e.detail.value)},()=>this.sync())},
  sync(){const r=this.data.records;const left=r[this.data.leftIndex]||null;const right=r[this.data.rightIndex]||null;const delta=left&&right?Number(right.confluence)-Number(left.confluence):0;this.setData({left,right,delta,deltaText:`${delta>=0?'+':''}${delta}`})},
  preview(e){const rec=e.currentTarget.dataset.side==='left'?this.data.left:this.data.right;if(rec)wx.previewImage({showmenu:false,current:rec.images[0],urls:rec.images})}
})
