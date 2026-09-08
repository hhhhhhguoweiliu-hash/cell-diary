const storage=require('../../utils/storage')
const cloudSync=require('../../utils/cloud-sync')

function pad(n){return String(n).padStart(2,'0')}
function timeText(ts){const d=new Date(Number(ts||0));if(Number.isNaN(d.getTime()))return '未记录时间';return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`}
function imageKey(recordId,index){return `${recordId}::${index}`}
function bytesText(bytes){const n=Number(bytes||0);if(n<1024)return `${n} B`;if(n<1024*1024)return `${(n/1024).toFixed(1)} KB`;if(n<1024*1024*1024)return `${(n/1024/1024).toFixed(1)} MB`;return `${(n/1024/1024/1024).toFixed(2)} GB`}
function uploadErrorText(code){
  if(code==='SPACE_PLAN_REQUIRED')return '当前没有有效图片空间，请先开通空间额度。'
  if(code==='CLOUD_STORAGE_QUOTA_EXCEEDED')return '剩余云空间不足，未继续上传。'
  if(code==='IMAGE_SYNC_CONSENT_REQUIRED')return '图片同步授权已关闭，请重新授权。'
  if(code==='CLOUD_RECORD_NOT_FOUND')return '对应文字记录尚未进入云端，请先完成文字同步后重试。'
  return code||'图片上传失败'
}

Page({
  data:{
    groups:[],selectedKeys:[],selectedCount:0,uploadableCount:0,totalImages:0,syncedCount:0,
    uploading:false,progressText:'',cloudUsageText:'0 B',cloudQuotaText:'未开通',cloudRemainingText:'—',cloudPlanActive:false,
    imageConsent:false,textConsent:false
  },
  onShow(){this.load()},
  async load(){
    let usage={usedBytes:0,quotaBytes:0,remainingBytes:0,planActive:false,textSyncConsent:false,imageSyncConsent:false}
    try{usage=await cloudSync.getUsage()}catch(err){}
    const selected=new Set(this.data.selectedKeys||[])
    const records=storage.getAllRecords().filter(r=>Array.isArray(r.images)&&r.images.length)
    const map=new Map();let totalImages=0,syncedCount=0,uploadableCount=0
    for(const record of records){
      const meta=storage.normalizeImageMeta(record),groupName=String(record.experimentGroup||'').trim()||'未分组'
      if(!map.has(groupName))map.set(groupName,[])
      const images=meta.map((item,index)=>{
        const synced=!!item.cloudFileID,key=imageKey(record.id,index)
        totalImages++;if(synced)syncedCount++;else uploadableCount++
        if(synced)selected.delete(key)
        return {key,index,src:item.src,synced,selected:!synced&&selected.has(key),sourceType:item.sourceType||'image',cloudSize:Number(item.cloudSize||0)}
      })
      map.get(groupName).push({id:record.id,cellId:record.cellId,cellName:record.cellName||'未命名细胞',experimentGroup:groupName,timeText:timeText(record.createdAt),images,total:images.length,unsynced:images.filter(x=>!x.synced).length,selectedCount:images.filter(x=>x.selected).length})
    }
    const groups=[...map.entries()].map(([name,groupRecords])=>({name,records:groupRecords,total:groupRecords.reduce((s,r)=>s+r.total,0),unsynced:groupRecords.reduce((s,r)=>s+r.unsynced,0),selectedCount:groupRecords.reduce((s,r)=>s+r.selectedCount,0)}))
    this.setData({
      groups,selectedKeys:[...selected],selectedCount:selected.size,uploadableCount,totalImages,syncedCount,
      cloudUsageText:bytesText(usage.usedBytes),cloudQuotaText:Number(usage.quotaBytes||0)>0?bytesText(usage.quotaBytes):'未开通',cloudRemainingText:Number(usage.quotaBytes||0)>0?bytesText(usage.remainingBytes):'—',
      cloudPlanActive:!!usage.planActive,imageConsent:!!usage.imageSyncConsent,textConsent:!!usage.textSyncConsent
    })
  },
  rebuildSelection(next){this.setData({selectedKeys:[...next]});this.load()},
  toggleImage(e){
    if(this.data.uploading||e.currentTarget.dataset.synced)return
    const key=e.currentTarget.dataset.key;if(!key)return
    const next=new Set(this.data.selectedKeys||[]);next.has(key)?next.delete(key):next.add(key);this.rebuildSelection(next)
  },
  toggleRecord(e){
    if(this.data.uploading)return
    const id=e.currentTarget.dataset.id;let record=null
    for(const group of this.data.groups){record=group.records.find(r=>r.id===id);if(record)break}
    if(!record)return
    const keys=record.images.filter(x=>!x.synced).map(x=>x.key),next=new Set(this.data.selectedKeys||[]),all=keys.length&&keys.every(k=>next.has(k));keys.forEach(k=>all?next.delete(k):next.add(k));this.rebuildSelection(next)
  },
  toggleGroup(e){
    if(this.data.uploading)return
    const name=e.currentTarget.dataset.name,group=this.data.groups.find(g=>g.name===name);if(!group)return
    const keys=[];group.records.forEach(r=>r.images.forEach(x=>{if(!x.synced)keys.push(x.key)}))
    const next=new Set(this.data.selectedKeys||[]),all=keys.length&&keys.every(k=>next.has(k));keys.forEach(k=>all?next.delete(k):next.add(k));this.rebuildSelection(next)
  },
  selectAll(){
    if(this.data.uploading)return
    const keys=[];this.data.groups.forEach(g=>g.records.forEach(r=>r.images.forEach(x=>{if(!x.synced)keys.push(x.key)})));this.rebuildSelection(new Set(keys))
  },
  clearSelection(){if(!this.data.uploading)this.rebuildSelection(new Set())},
  async uploadSelected(){
    if(this.data.uploading)return
    const selected=new Set(this.data.selectedKeys||[]);if(!selected.size)return wx.showToast({title:'请先选择图片',icon:'none'})
    try{await cloudSync.requestImageConsent()}catch(err){return wx.showModal({title:'无法上传',content:uploadErrorText(String(err&&err.message||'')),showCancel:false})}
    let usage
    try{usage=await cloudSync.getUsage()}catch(err){return wx.showModal({title:'无法读取空间',content:String(err&&err.message||'SPACE_STATUS_FAILED'),showCancel:false})}
    if(!usage.planActive)return wx.showModal({title:'需要图片空间',content:'图片授权已经开启，但当前账号还没有有效图片空间额度。开通空间后才能上传所选图片；本地图片不会受影响。',showCancel:false})
    const queue=[]
    for(const group of this.data.groups)for(const record of group.records)for(const image of record.images)if(!image.synced&&selected.has(image.key))queue.push({recordId:record.id,index:image.index,filePath:image.src,key:image.key})
    if(!queue.length)return wx.showToast({title:'没有待上传图片',icon:'none'})
    const confirmed=await new Promise(resolve=>wx.showModal({title:`上传 ${queue.length} 张图片？`,content:`只会上传你当前选中的图片。服务器会逐张校验空间额度；已上传图片不会重复上传。当前剩余空间：${bytesText(usage.remainingBytes)}。`,confirmText:'开始上传',cancelText:'取消',success:r=>resolve(!!r.confirm),fail:()=>resolve(false)}))
    if(!confirmed)return
    this.setData({uploading:true,progressText:`准备上传 0 / ${queue.length}`})
    let success=0,failed=0,stopped=''
    try{
      await cloudSync.seed(storage.getCells(),storage.getAllRecords())
      for(let i=0;i<queue.length;i++){
        const item=queue[i];this.setData({progressText:`正在上传 ${i+1} / ${queue.length}`})
        try{
          const result=await cloudSync.uploadRecordImage({recordId:item.recordId,index:item.index,filePath:item.filePath,variant:'direct'})
          storage.updateImageMeta(item.recordId,item.index,{cloudFileID:result.cloudFileID,cloudSize:result.cloudSize,cloudUploadedAt:result.cloudUploadedAt,cloudVariant:result.cloudVariant||'direct'})
          selected.delete(item.key);success++
        }catch(err){
          const code=String(err&&err.message||'');failed++
          if(code==='SPACE_PLAN_REQUIRED'||code==='CLOUD_STORAGE_QUOTA_EXCEEDED'||code==='IMAGE_SYNC_CONSENT_REQUIRED'){stopped=code;break}
        }
      }
    }catch(err){stopped=String(err&&err.message||'SYNC_FAILED')}
    finally{this.setData({uploading:false,progressText:'',selectedKeys:[...selected]});await this.load()}
    const parts=[`成功 ${success} 张`];if(failed)parts.push(`失败 ${failed} 张`);if(stopped)parts.push(uploadErrorText(stopped))
    wx.showModal({title:'上传完成',content:parts.join('；'),showCancel:false})
  }
})
