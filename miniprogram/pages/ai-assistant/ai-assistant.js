const storage=require('../../utils/storage')
const ai=require('../../utils/ai')

Page({
  data:{
    input:'',result:'',loading:false,
    cellOptions:[],selectedIndex:0,selectedCellId:'',
    onlineReady:false,providerText:'',source:''
  },
  onShow(){this.load()},
  load(){
    const cells=storage.getCells().filter(c=>!c.archived).sort((a,b)=>(b.lastRecordAt||0)-(a.lastRecordAt||0))
    this._cells=cells
    const cellOptions=cells.map(c=>({id:c.id,label:`${c.alias||c.name}${c.passage?` · P${c.passage}`:''}`}))
    let selectedIndex=this.data.selectedIndex
    if(selectedIndex>=cellOptions.length)selectedIndex=0
    const selected=cellOptions[selectedIndex]
    const status=ai.getOnlineStatus()
    this.setData({
      cellOptions,selectedIndex,selectedCellId:selected?selected.id:'',
      onlineReady:status.available,
      providerText:status.available?`${status.provider} · ${status.model}`:'在线 AI 等待云开发开通'
    })
  },
  onCellChange(e){
    const selectedIndex=Number(e.detail.value||0)
    const selected=this.data.cellOptions[selectedIndex]
    this.setData({selectedIndex,selectedCellId:selected?selected.id:''})
  },
  onInput(e){this.setData({input:e.detail.value})},
  async generate(){
    if(this.data.loading)return
    const text=String(this.data.input||'').trim()
    if(!text){wx.showToast({title:'先写下实验信息',icon:'none'});return}

    const cell=(this._cells||[])[this.data.selectedIndex]||null
    const records=cell?storage.getRecords(cell.id).sort((a,b)=>b.createdAt-a.createdAt):[]
    const status=ai.getOnlineStatus()
    this.setData({loading:true,result:'',source:status.available?'online':'local'})

    if(status.available){
      try{
        const response=await ai.generateRecordOnline(text,{
          cell,records,
          onChunk:result=>this.setData({result})
        })
        this.setData({result:response.text,source:'online',providerText:`在线 AI · 本次 ${response.creditCost} 额度 · 剩余 ${response.creditBalance}`})
        return
      }catch(err){
        console.warn('Online AI unavailable:',String(err&&err.message||'AI_FAILED'))
        wx.showToast({title:err&&err.message==='AI_CREDIT_EXHAUSTED'?'AI额度不足，已本地整理':'在线AI暂不可用，已本地整理',icon:'none'})
      }finally{
        this.setData({loading:false})
      }
    }

    this.setData({
      result:ai.generateRecord(text),
      source:'local',
      providerText:'本地兜底整理 · 未调用在线模型',
      loading:false
    })
  },
  copyResult(){
    if(!this.data.result)return
    wx.setClipboardData({data:this.data.result})
  }
})
