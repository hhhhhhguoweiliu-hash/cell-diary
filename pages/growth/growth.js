const storage=require('../../utils/storage')
const growth=require('../../utils/growth')

Page({
  data:{
    cellOptions:[],selectedIndex:0,selectedCellId:'',selectedCellName:'',
    points:[],stats:{count:0,avg:0,min:0,max:0,latest:0,change:0,spanDays:0,dailyChange:null},
    baseline:{ready:false,count:0,text:''},comparison:'',summary:'',hasData:false
  },
  onLoad(options){this._requestedCellId=options.cellId||''},
  onReady(){this._canvasReady=true;this.drawChart()},
  onShow(){this.load()},
  load(){
    const cells=storage.getCells().slice().sort((a,b)=>(b.lastRecordAt||0)-(a.lastRecordAt||0))
    const cellOptions=cells.map(c=>({id:c.id,label:`${c.alias||c.name}${c.passage?` · P${c.passage}`:''}`}))
    if(!cells.length){
      this.setData({cellOptions:[],points:[],hasData:false,summary:'先建立细胞档案并记录汇合度，之后这里会形成成长曲线。'})
      return
    }
    let selectedIndex=0
    const target=this._requestedCellId||this.data.selectedCellId
    if(target){const found=cells.findIndex(c=>c.id===target);if(found>=0)selectedIndex=found}
    this._cells=cells
    this.setData({cellOptions,selectedIndex},()=>this.loadSelected())
  },
  onCellChange(e){
    const selectedIndex=Number(e.detail.value||0)
    this._requestedCellId=''
    this.setData({selectedIndex},()=>this.loadSelected())
  },
  loadSelected(){
    const cell=(this._cells||[])[this.data.selectedIndex]
    if(!cell)return
    const records=storage.getRecords(cell.id)
    const points=growth.buildPoints(cell,records)
    const stats=growth.buildStats(points)
    const sameNameIds=storage.getCells().filter(c=>c.id!==cell.id&&String(c.name||'').trim().toLowerCase()===String(cell.name||'').trim().toLowerCase()).map(c=>c.id)
    const referenceRecords=storage.getAllRecords().filter(r=>sameNameIds.indexOf(r.cellId)>=0)
    const baseline=growth.buildBaseline(referenceRecords)
    const comparison=growth.compareLatest(points,baseline)
    let summary='暂无汇合度记录。'
    if(points.length){
      summary=`本批已有 ${stats.count} 个观察节点，当前 ${stats.latest}%，平均 ${stats.avg}%，最高 ${stats.max}%。`
      if(stats.dailyChange!==null)summary+=` 从首个到最近节点，平均每天变化约 ${stats.dailyChange>0?'+':''}${stats.dailyChange} 个百分点。`
    }
    this.setData({
      selectedCellId:cell.id,
      selectedCellName:cell.alias||cell.name,
      points,stats,baseline,comparison,summary,hasData:points.length>0
    },()=>this.drawChart())
  },
  drawChart(){
    if(!this._canvasReady||!this.data.hasData)return
    this.createSelectorQuery().select('#growthChart').boundingClientRect(rect=>{
      if(!rect||!rect.width||!rect.height)return
      const ctx=wx.createCanvasContext('growthChart',this)
      const width=rect.width,height=rect.height
      const pad={left:42,right:16,top:18,bottom:34}
      const plotW=Math.max(10,width-pad.left-pad.right)
      const plotH=Math.max(10,height-pad.top-pad.bottom)
      const points=this.data.points
      ctx.clearRect(0,0,width,height)
      ctx.setFontSize(10)
      ;[0,25,50,75,100].forEach(value=>{
        const y=pad.top+(100-value)/100*plotH
        ctx.setStrokeStyle('#E4ECE7');ctx.setLineWidth(1)
        ctx.beginPath();ctx.moveTo(pad.left,y);ctx.lineTo(width-pad.right,y);ctx.stroke()
        ctx.setFillStyle('#839088');ctx.fillText(`${value}%`,6,y+3)
      })
      const minDay=Math.min(...points.map(p=>p.day)),maxDay=Math.max(...points.map(p=>p.day))
      const sameDay=minDay===maxDay
      const coords=points.map((p,index)=>({
        x:sameDay?(points.length===1?pad.left+plotW/2:pad.left+index/(points.length-1)*plotW):pad.left+(p.day-minDay)/(maxDay-minDay)*plotW,
        y:pad.top+(100-p.value)/100*plotH,
        point:p
      }))
      if(coords.length>1){
        ctx.setStrokeStyle('#2F6B50');ctx.setLineWidth(2)
        ctx.beginPath();ctx.moveTo(coords[0].x,coords[0].y)
        coords.slice(1).forEach(c=>ctx.lineTo(c.x,c.y));ctx.stroke()
      }
      coords.forEach(c=>{
        ctx.setFillStyle('#2F6B50');ctx.beginPath();ctx.arc(c.x,c.y,4,0,Math.PI*2);ctx.fill()
      })
      const indexes=[0,Math.floor((coords.length-1)/2),coords.length-1].filter((v,i,a)=>a.indexOf(v)===i)
      ctx.setFillStyle('#68786F');ctx.setFontSize(10)
      indexes.forEach(index=>{
        const c=coords[index];const label=c.point.label
        const shift=index===0?0:(index===coords.length-1?-18:-9)
        ctx.fillText(label,c.x+shift,height-10)
      })
      ctx.draw()
    }).exec()
  }
})
