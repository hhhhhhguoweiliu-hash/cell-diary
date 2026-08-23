const storage=require('../../utils/storage')
const fmt=require('../../utils/format')
const scoreText={good:'良好',watch:'观察',bad:'异常'}
Page({
  data:{cellId:'',cell:null,record:null,tempFile:''},
  onLoad(options){
    const cellId=options.cellId||''; const cell=storage.getCell(cellId)
    const record=storage.getRecords(cellId).sort((a,b)=>b.createdAt-a.createdAt)[0]||null
    this.setData({cellId,cell,record})
  },
  onReady(){this.drawCard()},
  drawCard(){
    const {cell,record}=this.data
    if(!cell){return}
    const ctx=wx.createCanvasContext('shareCanvas',this)
    ctx.setFillStyle('#F2F7F3');ctx.fillRect(0,0,340,450)
    ctx.setFillStyle('#245C45');ctx.fillRect(0,0,340,78)
    ctx.setFillStyle('#FFFFFF');ctx.setFontSize(14);ctx.fillText('显微日记 · MICRO DIARY',22,31)
    ctx.setFontSize(11);ctx.setGlobalAlpha(.8);ctx.fillText('记录每一次显微观察与培养变化',22,54);ctx.setGlobalAlpha(1)
    const drawBody=(imagePath)=>{
      ctx.setFillStyle('#213028');ctx.setFontSize(24);ctx.fillText(cell.alias||cell.name,22,116)
      ctx.setFillStyle('#718179');ctx.setFontSize(12);ctx.fillText(`${cell.name} · P${cell.passage||'-'} · ${cell.condition||'未填条件'}`,22,139)
      if(imagePath){ctx.drawImage(imagePath,22,158,296,166)}else{ctx.setFillStyle('#E5ECE8');ctx.fillRect(22,158,296,166);ctx.setFillStyle('#7E8D85');ctx.setFontSize(14);ctx.fillText('本次记录没有显微图片',98,245)}
      const y=352
      ctx.setFillStyle('#FFFFFF');ctx.fillRect(22,338,296,72)
      ctx.setFillStyle('#213028');ctx.setFontSize(20);ctx.fillText(record?`${record.confluence}%`:'-',40,y+14)
      ctx.setFontSize(11);ctx.setFillStyle('#7B8A82');ctx.fillText('汇合度',40,y+35)
      ctx.setFillStyle('#213028');ctx.setFontSize(15);ctx.fillText(record?(scoreText[record.score]||'未评级'):'未记录',128,y+12)
      ctx.setFontSize(11);ctx.setFillStyle('#7B8A82');ctx.fillText('状态',128,y+35)
      ctx.setFillStyle('#213028');ctx.setFontSize(13);ctx.fillText(record?(record.operation||'无操作'):'-',218,y+12)
      ctx.setFontSize(11);ctx.setFillStyle('#7B8A82');ctx.fillText('今日操作',218,y+35)
      ctx.setFillStyle('#7A8981');ctx.setFontSize(10);ctx.fillText(record?fmt.formatDate(record.createdAt):fmt.formatDate(),22,432)
      ctx.setTextAlign('right');ctx.fillText('由「显微日记」生成',318,432);ctx.setTextAlign('left')
      ctx.draw(false,()=>setTimeout(()=>this.exportCanvas(),120))
    }
    if(record&&record.images&&record.images[0]){
      wx.getImageInfo({src:record.images[0],success:r=>drawBody(r.path),fail:()=>drawBody('')})
    }else drawBody('')
  },
  exportCanvas(){
    wx.canvasToTempFilePath({canvasId:'shareCanvas',width:340,height:450,destWidth:680,destHeight:900,success:r=>this.setData({tempFile:r.tempFilePath})},this)
  },
  shareImage(){
    if(!this.data.tempFile){wx.showToast({title:'状态卡生成中',icon:'none'});return}
    if(typeof wx.showShareImageMenu==='function') wx.showShareImageMenu({path:this.data.tempFile})
    else wx.saveImageToPhotosAlbum({filePath:this.data.tempFile,success:()=>wx.showToast({title:'已保存到相册',icon:'success'})})
  },
  copyText(){
    const {cell,record}=this.data
    const text=record?`🔬 ${cell.alias||cell.name}\n${cell.name} · P${record.passage||'-'} · ${record.condition||'-'}\n汇合度：${record.confluence}%\n状态：${scoreText[record.score]||'未评级'}\n操作：${record.operation||'无操作'}\n${record.note||''}\n—— 显微日记`:`🔬 ${cell.alias||cell.name} · 显微日记`
    wx.setClipboardData({data:text})
  }
})
