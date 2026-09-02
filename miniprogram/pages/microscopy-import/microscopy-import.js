const WEB_IMPORT_URL='https://cell-diary.vercel.app/microscopy-import'
const PENDING_KEY='cell_diary_desktop_import_pending_v1'

function safeCount(value){const n=Number(value||1);return Math.max(1,Math.min(4,Number.isFinite(n)?n:1))}
function cleanName(value){return String(value||'image').replace(/[^a-zA-Z0-9._-]+/g,'_').slice(-80)}
function dataUrlBase64(value){const text=String(value||'');const i=text.indexOf(',');return i>=0?text.slice(i+1):''}

Page({
  data:{src:''},
  onLoad(options){this.setData({src:`${WEB_IMPORT_URL}?max=${safeCount(options&&options.max)}`})},
  onMessage(e){
    const list=e&&e.detail&&Array.isArray(e.detail.data)?e.detail.data:[]
    const payload=[...list].reverse().find(x=>x&&x.type==='microscopy-import-v1')
    if(!payload||!Array.isArray(payload.items))return
    const fs=wx.getFileSystemManager(),saved=[]
    for(let i=0;i<payload.items.length;i++){
      const item=payload.items[i]||{},base64=dataUrlBase64(item.previewDataUrl)
      if(!base64)continue
      const filePath=`${wx.env.USER_DATA_PATH}/microscopy_web_${Date.now()}_${i}_${cleanName(item.name)}.png`
      try{
        fs.writeFileSync(filePath,base64,'base64')
        saved.push(Object.assign({},item,{previewPath:filePath,previewDataUrl:undefined}))
      }catch(err){console.error('[microscopy-import] write preview failed',err)}
    }
    if(saved.length){
      try{wx.setStorageSync(PENDING_KEY,{createdAt:Date.now(),items:saved})}catch(err){console.error('[microscopy-import] cache result failed',err)}
    }
  },
  onWebError(e){console.error('[microscopy-import] web-view error',e)}
})
