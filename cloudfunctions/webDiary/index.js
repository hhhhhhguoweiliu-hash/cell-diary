const tcb=require('@cloudbase/node-sdk')
const crypto=require('crypto')

const app=tcb.init({env:tcb.SYMBOL_CURRENT_ENV})
const db=app.database()

const CELLS='cell_diary_cells'
const RECORDS='cell_diary_records'
const PAIRS='cell_diary_pair_codes'
const SESSIONS='cell_diary_web_sessions'
const ATTEMPTS='cell_diary_web_pair_attempts'
const USAGE='cell_diary_storage_usage'
const REQUIRED_COLLECTIONS=[CELLS,RECORDS,PAIRS,SESSIONS,ATTEMPTS,USAGE]
const SESSION_MS=30*24*60*60*1000
const ATTEMPT_WINDOW_MS=10*60*1000
const ATTEMPT_LIMIT=12
const ACTIONS=new Set(['redeemPairCode','status','unlink','snapshot'])
let collectionsReady=false
let collectionsReadyPromise=null

function now(){return Date.now()}
function hash(value){return crypto.createHash('sha256').update(String(value||'')).digest('hex')}
function legacyHash(value){return hash(value).slice(0,32)}
function clean(value,max=500){return String(value==null?'':value).trim().slice(0,max)}
function clone(value){return JSON.parse(JSON.stringify(value||{}))}
function firstDoc(res){const data=res&&res.data;return Array.isArray(data)?(data[0]||null):(data||null)}
function isCollectionExistsError(err){
  const text=String(err&&((err.code||'')+' '+(err.message||err.errMsg||''))||'').toLowerCase()
  return text.includes('already exist')||text.includes('collection exist')||text.includes('database_collection_exist')||text.includes('database_collection_already_exist')||text.includes('resourceexist')||text.includes('resource exist')||text.includes('table exist')||text.includes('table already exist')||text.includes('409')
}
async function ensureCollections(){
  if(collectionsReady)return
  if(collectionsReadyPromise)return collectionsReadyPromise
  collectionsReadyPromise=(async()=>{
    for(const name of REQUIRED_COLLECTIONS){
      try{await db.createCollection(name)}catch(err){if(!isCollectionExistsError(err))throw err}
    }
    collectionsReady=true
  })()
  try{await collectionsReadyPromise}finally{collectionsReadyPromise=null}
}
function stripServer(item){const x=clone(item);delete x._id;delete x._openid;delete x.ownerOpenId;delete x.cloudUpdatedAt;delete x.localId;return x}

function parseTextBody(value,isBase64){
  if(typeof value!=='string')return null
  let text=value.trim()
  if(!text)return {}
  if(isBase64){try{text=Buffer.from(text,'base64').toString('utf8').trim()}catch(e){}}
  try{return JSON.parse(text)}catch(e){}
  if(!isBase64){
    try{
      const decoded=Buffer.from(text,'base64').toString('utf8').trim()
      if(decoded&&decoded[0]==='{')return JSON.parse(decoded)
    }catch(e){}
  }
  try{
    const params=new URLSearchParams(text),out={}
    for(const [k,v] of params.entries())out[k]=v
    if(Object.keys(out).length)return out
  }catch(e){}
  return null
}
function isActionPayload(value){return !!(value&&typeof value==='object'&&ACTIONS.has(clean(value.action,40)))}
function findActionPayload(value,depth=0,seen=new Set()){
  if(value==null||depth>5)return null
  if(Buffer.isBuffer(value)){
    const parsed=parseTextBody(value.toString('utf8'),false)
    return parsed?findActionPayload(parsed,depth+1,seen):null
  }
  if(typeof value==='string'){
    const parsed=parseTextBody(value,false)
    return parsed?findActionPayload(parsed,depth+1,seen):null
  }
  if(typeof value!=='object')return null
  if(seen.has(value))return null
  seen.add(value)
  if(isActionPayload(value))return value
  if(Array.isArray(value)){
    for(const item of value.slice(0,20)){
      const found=findActionPayload(item,depth+1,seen)
      if(found)return found
    }
    return null
  }
  for(const key of Object.keys(value).slice(0,60)){
    if(String(key).toLowerCase()==='headers')continue
    const found=findActionPayload(value[key],depth+1,seen)
    if(found)return found
  }
  return null
}
function parseBody(event,context){
  const direct=findActionPayload(event)
  if(direct)return direct
  const fromContext=findActionPayload(context)
  if(fromContext)return fromContext

  if(!event)return {}
  if(Buffer.isBuffer(event)){
    const parsed=parseTextBody(event.toString('utf8'),false)
    return parsed&&typeof parsed==='object'?parsed:{}
  }
  if(typeof event==='string'){
    const parsed=parseTextBody(event,false)
    return parsed&&typeof parsed==='object'?parsed:{}
  }
  if(typeof event!=='object')return {}

  const candidates=[
    [event.body,!!event.isBase64Encoded],
    [event.data,false],
    [event.payload,false],
    [event.requestBody,false],
    [event.request&&event.request.body,false],
    [context&&context.httpContext&&context.httpContext.body,false]
  ]
  for(const [candidate,isBase64] of candidates){
    if(candidate==null)continue
    if(candidate&&typeof candidate==='object'&&!Buffer.isBuffer(candidate))return candidate
    const parsed=Buffer.isBuffer(candidate)?parseTextBody(candidate.toString('utf8'),false):parseTextBody(candidate,isBase64)
    if(parsed&&typeof parsed==='object')return parsed
  }
  return event
}
function shape(value,depth=0,seen=new Set()){
  if(value==null)return value===null?'null':'undefined'
  if(Buffer.isBuffer(value))return {type:'buffer',length:value.length}
  if(typeof value==='string')return {type:'string',length:value.length}
  if(typeof value!=='object')return {type:typeof value}
  if(seen.has(value))return {type:'circular'}
  seen.add(value)
  if(Array.isArray(value))return {type:'array',length:value.length,first:value.length&&depth<2?shape(value[0],depth+1,seen):undefined}
  const keys=Object.keys(value).slice(0,40)
  const out={type:'object',keys}
  if(depth<2){
    out.children={}
    for(const key of keys.slice(0,20)){
      const lower=String(key).toLowerCase()
      if(lower.includes('token')||lower.includes('code')||lower.includes('authorization')||lower.includes('cookie')){
        out.children[key]={type:typeof value[key],redacted:true}
      }else{
        out.children[key]=shape(value[key],depth+1,seen)
      }
    }
  }
  return out
}
function headerMap(event,context){
  const raw=Object.assign({},event&&event.headers||{},context&&context.httpContext&&context.httpContext.headers||{})
  const out={};Object.keys(raw).forEach(k=>{out[String(k).toLowerCase()]=raw[k]});return out
}
function clientFingerprint(event,context,body){
  const h=headerMap(event,context)
  const forwarded=clean(h['x-forwarded-for']||h['x-real-ip']||'',200).split(',')[0]
  const ip=forwarded||clean(context&&context.httpContext&&(context.httpContext.clientIp||context.httpContext.clientIP),120)||clean(event&&event.requestContext&&event.requestContext.identity&&event.requestContext.identity.sourceIp,120)
  const ua=clean(h['user-agent'],300)
  const deviceId=clean(body&&body.deviceId,160)
  return hash(`${ip}|${ua}|${deviceId}`).slice(0,40)
}
function httpJson(statusCode,data){return {statusCode,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'},body:JSON.stringify(data)}}
async function rateLimitPair(key){
  const id=hash(key).slice(0,40),t=now();let row=null
  try{row=firstDoc(await db.collection(ATTEMPTS).doc(id).get())}catch(e){}
  const windowStart=Number(row&&row.windowStart||0),count=Number(row&&row.count||0)
  if(windowStart&&t-windowStart<ATTEMPT_WINDOW_MS&&count>=ATTEMPT_LIMIT)throw new Error('PAIR_RATE_LIMITED')
  const next=t-windowStart>=ATTEMPT_WINDOW_MS||!windowStart?{windowStart:t,count:1}:{windowStart,count:count+1}
  await db.collection(ATTEMPTS).doc(id).set(Object.assign({},next,{updatedAt:db.serverDate(),expiresAt:t+ATTEMPT_WINDOW_MS}))
}
async function createSession(owner,body){
  const token=crypto.randomBytes(32).toString('base64url')
  const id=hash(token),expiresAt=now()+SESSION_MS
  await db.collection(SESSIONS).doc(id).set({ownerOpenId:owner,tokenHash:id,deviceId:clean(body&&body.deviceId,160),label:clean(body&&body.deviceLabel||'Web Desktop',80),createdAt:db.serverDate(),lastSeenAt:db.serverDate(),expiresAt,revoked:false})
  return {sessionToken:token,expiresAt}
}
async function getSession(token){
  token=clean(token,500);if(token.length<20)return null
  let row=null;try{row=firstDoc(await db.collection(SESSIONS).doc(hash(token)).get())}catch(e){}
  if(!row||row.revoked||!row.ownerOpenId)return null
  if(Number(row.expiresAt||0)<now()){
    await db.collection(SESSIONS).doc(hash(token)).remove().catch(()=>{})
    return null
  }
  return row
}
async function requireSession(token){const row=await getSession(token);if(!row)throw new Error('WEB_SESSION_REQUIRED');return row}
async function redeem(code,body,event,context){
  await rateLimitPair(clientFingerprint(event,context,body))
  code=clean(code,12);if(!/^\d{6}$/.test(code))throw new Error('PAIR_CODE_INVALID')
  let pair=null;try{pair=firstDoc(await db.collection(PAIRS).doc(code).get())}catch(e){}
  if(!pair)throw new Error('PAIR_CODE_NOT_FOUND')
  if(pair.used)throw new Error('PAIR_CODE_USED')
  if(Number(pair.expiresAt||0)<now())throw new Error('PAIR_CODE_EXPIRED')
  const session=await createSession(pair.ownerOpenId,body)
  await db.collection(PAIRS).doc(code).update({used:true,usedAt:db.serverDate(),sessionHash:hash(session.sessionToken).slice(0,32)}).catch(()=>{})
  return {linked:true,sessionToken:session.sessionToken,expiresAt:session.expiresAt}
}
async function status(token){const row=await getSession(token);return {linked:!!row,expiresAt:row&&row.expiresAt||null}}
async function unlink(token){token=clean(token,500);if(token.length>=20)await db.collection(SESSIONS).doc(hash(token)).remove().catch(()=>{});return {unlinked:true}}
async function loadUsage(owner){try{const x=firstDoc(await db.collection(USAGE).doc(legacyHash(owner)).get());return {usedBytes:Number(x&&x.usedBytes||0),quotaBytes:null,plan:'beta-manual-upload'}}catch(e){return {usedBytes:0,quotaBytes:null,plan:'beta-manual-upload'}}}
async function resolveImageUrls(records){
  const fileIDs=[]
  for(const r of records){for(const item of (Array.isArray(r.imageMeta)?r.imageMeta:[])){if(item&&item.cloudFileID&&!fileIDs.includes(item.cloudFileID))fileIDs.push(item.cloudFileID)}}
  if(!fileIDs.length)return {}
  const map={}
  try{
    const res=await app.getTempFileURL({fileList:fileIDs})
    for(const item of (res&&res.fileList)||[]){if(item&&item.fileID)map[item.fileID]=item.tempFileURL||item.download_url||''}
  }catch(err){console.warn('[webDiary] temp URL failed',err&&err.message)}
  return map
}
async function snapshot(token){
  const session=await requireSession(token),owner=session.ownerOpenId
  const [cellsRes,recordsRes,usage]=await Promise.all([
    db.collection(CELLS).where({ownerOpenId:owner}).limit(1000).get(),
    db.collection(RECORDS).where({ownerOpenId:owner}).limit(1000).get(),
    loadUsage(owner)
  ])
  await db.collection(SESSIONS).doc(session.tokenHash).update({lastSeenAt:db.serverDate()}).catch(()=>{})
  const cells=(cellsRes.data||[]).map(stripServer),records=(recordsRes.data||[]).map(stripServer)
  const imageUrls=await resolveImageUrls(records)
  return {cells,records,imageUrls,usage,imagePolicy:{localByDefault:true,manualCloudUpload:true,webShowsCloudOnly:true}}
}

exports.main=async(event,context)=>{
  try{
    await ensureCollections()
    const body=parseBody(event,context),action=clean(body&&body.action,40),token=clean(body&&body.sessionToken,500)
    let result
    if(action==='redeemPairCode')result=await redeem(body.code,body,event,context)
    else if(action==='status')result=await status(token)
    else if(action==='unlink')result=await unlink(token)
    else if(action==='snapshot')result=await snapshot(token)
    else{
      const debug={event:shape(event),context:shape(context),parsed:shape(body)}
      console.warn('[webDiary] unknown action shape=',JSON.stringify(debug))
      return httpJson(400,{success:false,error:'UNKNOWN_ACTION',debug})
    }
    return httpJson(200,{success:true,result})
  }catch(err){
    console.error('[webDiary]',err)
    const code=err&&err.message?err.message:'WEB_DIARY_FAILED'
    const statusCode=code==='PAIR_RATE_LIMITED'?429:(code==='WEB_SESSION_REQUIRED'?401:400)
    return httpJson(statusCode,{success:false,error:code})
  }
}
