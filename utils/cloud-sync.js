const CONFIG_KEY='cell_diary_cloud_config_v1'
const COLLECTION='cell_diary_backups'
let initializedEnv=''

function getConfig(){return wx.getStorageSync(CONFIG_KEY)||{envId:''}}
function setEnvId(envId){const config={envId:(envId||'').trim()};wx.setStorageSync(CONFIG_KEY,config);initializedEnv='';return config}
function isConfigured(){return !!getConfig().envId}
function ensureCloud(){
  const envId=getConfig().envId
  if(!envId) throw new Error('CLOUD_NOT_CONFIGURED')
  if(!wx.cloud) throw new Error('CLOUD_UNAVAILABLE')
  if(initializedEnv!==envId){wx.cloud.init({env:envId,traceUser:true});initializedEnv=envId}
  return wx.cloud.database({env:envId})
}
async function uploadBackup(payload){
  const db=ensureCloud()
  const res=await db.collection(COLLECTION).add({data:{schemaVersion:1,app:'细胞日记本',createdAt:db.serverDate(),clientCreatedAt:Date.now(),payload}})
  return res
}
async function downloadLatest(){
  const db=ensureCloud()
  const res=await db.collection(COLLECTION).orderBy('createdAt','desc').limit(1).get()
  if(!res.data||!res.data.length) throw new Error('CLOUD_BACKUP_NOT_FOUND')
  return res.data[0].payload
}

module.exports={getConfig,setEnvId,isConfigured,uploadBackup,downloadLatest,COLLECTION}
