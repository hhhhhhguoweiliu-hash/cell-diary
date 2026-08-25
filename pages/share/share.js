const storage=require('../../utils/storage')
const fmt=require('../../utils/format')

function confluenceText(record){return record?`${Number(record.confluence||0)}%`:'-'}

Page({
  data:{cellId:'',cell:null,records:[],firstRecord:null,latestRecord:null,firstPhotoRecord:null,lastPhotoRecord:null,tempFile:''},
  onLoad(options){
    const cellId=options.cellId||''
    const cell=storage.getCell(cellId)
    const records=storage.getRecords(cellId).sort((a,b)=>a.createdAt-b.createdAt)
    const photoRecords=records.filter(r=>Array.isArray(r.images)&&r.images.length)
    this.setData({
      cellId,cell,records,
      firstRecord:records[0]||null,
      latestRecord:records[records.length-1]||null,
      firstPhotoRecord:photoRecords[0]||null,
      lastPhotoRecord:photoRecords[photoRecords.length-1]||null
    })
  },
  onReady(){this.drawCard()},
  dayLabel(record){
    if(!record)return '-'
    if(this.data.cell&&this.data.cell.startedAt)return `Day ${Math.max(1,fmt.daysBetween(this.data.cell.startedAt,record.createdAt)+1)}`
    return fmt.shortDate(record.createdAt)
  },
  loadImage(src){
    return new Promise(resolve=>{
      if(!src){resolve('');return}
      wx.getImageInfo({src,success:r=>resolve(r.path||''),fail:()=>resolve('')})
    })
  },
  async drawCard(){
    const {cell,records,firstRecord,latestRecord,firstPhotoRecord,lastPhotoRecord}=this.data
    if(!cell)return
    const firstSrc=firstPhotoRecord&&firstPhotoRecord.images&&firstPhotoRecord.images[0]
    const lastSrc=lastPhotoRecord&&lastPhotoRecord.images&&lastPhotoRecord.images[0]
    const [firstPath,lastPath]=await Promise.all([this.loadImage(firstSrc),this.loadImage(lastSrc)])
    const ctx=wx.createCanvasContext('shareCanvas',this)
    ctx.setFillStyle('#F2F7F3');ctx.fillRect(0,0,340,500)
    ctx.setFillStyle('#245C45');ctx.fillRect(0,0,340,82)
    ctx.setFillStyle('#FFFFFF');ctx.setFontSize(14);ctx.fillText('显微日记 · CELL GROWTH DIARY',22,31)
    ctx.setFontSize(11);ctx.setGlobalAlpha(.82);ctx.fillText('把一批细胞从第一天一直记录下去',22,56);ctx.setGlobalAlpha(1)

    ctx.setFillStyle('#213028');ctx.setFontSize(23);ctx.fillText(cell.alias||cell.name,22,119)
    ctx.setFillStyle('#718179');ctx.setFontSize(11);ctx.fillText(`${cell.name} · 当前 P${cell.passage||'-'} · ${cell.condition||'未填条件'}`,22,141)

    const leftX=22,rightX=176,imageY=166,imageW=142,imageH=112
    const drawPlaceholder=(x,label)=>{ctx.setFillStyle('#E5ECE8');ctx.fillRect(x,imageY,imageW,imageH);ctx.setFillStyle('#7E8D85');ctx.setFontSize(11);ctx.fillText(label,x+30,imageY+61)}
    if(firstPath)ctx.drawImage(firstPath,leftX,imageY,imageW,imageH);else drawPlaceholder(leftX,'暂无早期图片')
    if(lastPath)ctx.drawImage(lastPath,rightX,imageY,imageW,imageH);else drawPlaceholder(rightX,'暂无近期图片')

    ctx.setFillStyle('#5B6E63');ctx.setFontSize(11)
    ctx.fillText(firstPhotoRecord?this.dayLabel(firstPhotoRecord):'开始',leftX,imageY+132)
    ctx.setTextAlign('right');ctx.fillText(lastPhotoRecord?this.dayLabel(lastPhotoRecord):'现在',rightX+imageW,imageY+132);ctx.setTextAlign('left')
    ctx.setFillStyle('#245C45');ctx.setFontSize(18);ctx.fillText('→',163,imageY+61)

    ctx.setFillStyle('#FFFFFF');ctx.fillRect(22,320,296,112)
    ctx.setFillStyle('#213028');ctx.setFontSize(21);ctx.fillText(confluenceText(firstRecord),40,355)
    ctx.setFontSize(11);ctx.setFillStyle('#7B8A82');ctx.fillText('起始汇合',40,375)
    ctx.setFillStyle('#213028');ctx.setFontSize(21);ctx.fillText(confluenceText(latestRecord),133,355)
    ctx.setFontSize(11);ctx.setFillStyle('#7B8A82');ctx.fillText('最近汇合',133,375)
    ctx.setFillStyle('#213028');ctx.setFontSize(21);ctx.fillText(String(records.length),230,355)
    ctx.setFontSize(11);ctx.setFillStyle('#7B8A82');ctx.fillText('累计记录',230,375)

    const passages=records.filter(r=>r.operation==='传代').length
    const photos=records.reduce((sum,r)=>sum+(Array.isArray(r.images)?r.images.length:0),0)
    ctx.setFillStyle('#5F7167');ctx.setFontSize(11);ctx.fillText(`显微图片 ${photos} 张 · 传代记录 ${passages} 次`,40,408)

    ctx.setFillStyle('#7A8981');ctx.setFontSize(10)
    const start=firstRecord?fmt.formatDate(firstRecord.createdAt):(cell.startedAt||fmt.formatDate(cell.createdAt))
    const end=latestRecord?fmt.formatDate(latestRecord.createdAt):fmt.formatDate()
    ctx.fillText(`${start} → ${end}`,22,474)
    ctx.setTextAlign('right');ctx.fillText('由「显微日记」生成',318,474);ctx.setTextAlign('left')
    ctx.draw(false,()=>setTimeout(()=>this.exportCanvas(),120))
  },
  exportCanvas(){
    wx.canvasToTempFilePath({canvasId:'shareCanvas',width:340,height:500,destWidth:680,destHeight:1000,success:r=>this.setData({tempFile:r.tempFilePath})},this)
  },
  shareImage(){
    if(!this.data.tempFile){wx.showToast({title:'成长日记生成中',icon:'none'});return}
    if(typeof wx.showShareImageMenu==='function')wx.showShareImageMenu({path:this.data.tempFile})
    else wx.saveImageToPhotosAlbum({filePath:this.data.tempFile,success:()=>wx.showToast({title:'已保存到相册',icon:'success'})})
  },
  copyText(){
    const {cell,records,firstRecord,latestRecord}=this.data
    if(!cell)return
    const text=records.length
      ?`🔬 ${cell.alias||cell.name} · 我的细胞成长日记\n${cell.name} · 当前 P${cell.passage||'-'} · ${cell.condition||'-'}\n${this.dayLabel(firstRecord)} ${confluenceText(firstRecord)} → ${this.dayLabel(latestRecord)} ${confluenceText(latestRecord)}\n累计记录 ${records.length} 次，显微图片 ${records.reduce((sum,r)=>sum+(Array.isArray(r.images)?r.images.length:0),0)} 张\n—— 显微日记`
      :`🔬 ${cell.alias||cell.name} · 我的细胞成长日记\n这批细胞刚刚开始记录。\n—— 显微日记`
    wx.setClipboardData({data:text})
  }
})
