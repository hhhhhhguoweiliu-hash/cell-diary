const tcb=require('@cloudbase/node-sdk')
const crypto=require('crypto')

const app=tcb.init({env:tcb.SYMBOL_CURRENT_ENV})
const db=app.database()
const _=db.command

const CELLS='cell_diary_cells'
const RECORDS='cell_diary_records'
const PAIRS='cell_diary_pair_codes'
const SESSIONS='cell_diary_web_sessions'
const ATTEMPTS='cell_diary_web_pair_attempts'
const USAGE='cell_diary_storage_usage'
const AI_ASSETS='cell_diary_ai_assets'
const AI_CHARGES='cell_diary_ai_charges'
const AI_LEDGER='cell_diary_ai_ledger'
const AI_CONTRIBUTIONS='cell_diary_ai_contributions'
const REQUIRED_COLLECTIONS=[CELLS,RECORDS,PAIRS,SESSIONS,ATTEMPTS,USAGE,AI_ASSETS,AI_CHARGES,AI_LEDGER,AI_CONTRIBUTIONS]
const SESSION_MS=30*24*60*60*1000
const ATTEMPT_WINDOW_MS=10*60*1000
const ATTEMPT_LIMIT=12
const MAX_VISION_BYTES=5*1024*1024
const MAX_CONTRIBUTION_BYTES=20*1024*1024
const MAX_AI_IMAGES=8
const DEFAULT_AI_CREDITS=30
const AI_INPUT_CREDITS_PER_MILLION=600
const AI_OUTPUT_CREDITS_PER_MILLION=1800
const AI_MIN_REQUEST_CREDITS=1
const AI_MAX_RESERVE_CREDITS=120
const TRAINING_REWARD_PER_IMAGE=2
const SPACE_GRACE_MS=45*24*60*60*1000
const ACTIONS=new Set(['redeemPairCode','status','unlink','snapshot','pushSnapshot','spaceStatus','setPreferences','prepareVisionImage','authorizeVisionImage','deleteVisionImage','reserveAiCredits','settleAiCredits','refundAiCredits','contributeImages','revokeContribution','contributionStatus'])
let collectionsReady=false
let collectionsReadyPromise=null

function now(){return Date.now()}
function hash(value){const h=crypto.createHash('sha256');if(Buffer.isBuffer(value))h.update(value);else h.update(String(value||''));return h.digest('hex')}
function legacyHash(value){return hash(value).slice(0,32)}
function clean(value,max=500){return String(value==null?'':value).trim().slice(0,max)}
function clone(value){return JSON.parse(JSON.stringify(value||{}))}
function firstDoc(res){const data=res&&res.data;return Array.isArray(data)?(data[0]||null):(data||null)}
function integer(value,min=0,max=Number.MAX_SAFE_INTEGER){const n=Math.floor(Number(value||0));return Math.max(min,Math.min(max,Number.isFinite(n)?n:min))}
function isCollectionExistsError(err){
  const text=String(err&&((err.code||'')+' '+(err.message||err.errMsg||''))||'').toLowerCase()
  return text.includes('already exist')||text.includes('collection exist')||text.includes('database_collection_exist')||text.includes('database_collection_already_exist')||text.includes('resourceexist')||text.includes('resource exist')||text.includes('table exist')||text.includes('table already exist')||text.includes('409')
}
async function ensureCollections(){
  if(collectionsReady)return
  if(collectionsReadyPromise)return collectionsReadyPromise
  collectionsReadyPromise=(async()=>{for(const name of REQUIRED_COLLECTIONS){try{await db.createCollection(name)}catch(err){if(!isCollectionExistsError(err))throw err}}collectionsReady=true})()
  try{await collectionsReadyPromise}finally{collectionsReadyPromise=null}
}
function stripServer(item){const x=clone(item);delete x._id;delete x._openid;delete x.ownerOpenId;delete x.cloudUpdatedAt;delete x.localId;return x}
function safeCell(raw){const x=clone(raw);delete x._id;delete x._openid;delete x.ownerOpenId;delete x.images;delete x.mediaAssets;x.id=clean(x.id||x.legacyId,160);if(!x.id)throw new Error('LOCAL_ID_REQUIRED');return x}
function safeRecordText(raw){const x=clone(raw);delete x._id;delete x._openid;delete x.ownerOpenId;delete x.images;delete x.mediaAssets;delete x.mediaAssetIds;delete x.imageMeta;x.id=clean(x.id||x.legacyId,160);if(!x.id)throw new Error('LOCAL_ID_REQUIRED');return x}
function usageDocId(owner){return legacyHash(owner)}
function visionAssetDocId(owner,assetId){return `${legacyHash(owner).slice(0,12)}_${hash(assetId).slice(0,20)}`}
function aiChargeDocId(owner,chargeId){return `${legacyHash(owner).slice(0,12)}_${hash(chargeId).slice(0,24)}`}
function aiLedgerDocId(owner,chargeId,suffix){return `${legacyHash(owner).slice(0,12)}_${hash(`${chargeId}|${suffix}`).slice(0,24)}`}
function contributionDocId(owner,contentHash){return `${legacyHash(owner).slice(0,12)}_${hash(contentHash).slice(0,24)}`}

function parseTextBody(value,isBase64){
  if(typeof value!=='string')return null
  let text=value.trim();if(!text)return {}
  if(isBase64){try{text=Buffer.from(text,'base64').toString('utf8').trim()}catch(e){}}
  try{return JSON.parse(text)}catch(e){}
  if(!isBase64){try{const decoded=Buffer.from(text,'base64').toString('utf8').trim();if(decoded&&decoded[0]==='{')return JSON.parse(decoded)}catch(e){}}
  try{const params=new URLSearchParams(text),out={};for(const [k,v] of params.entries())out[k]=v;if(Object.keys(out).length)return out}catch(e){}
  return null
}
function isActionPayload(value){return !!(value&&typeof value==='object'&&ACTIONS.has(clean(value.action,40)))}
function findActionPayload(value,depth=0,seen=new Set()){
  if(value==null||depth>5)return null
  if(Buffer.isBuffer(value)){const parsed=parseTextBody(value.toString('utf8'),false);return parsed?findActionPayload(parsed,depth+1,seen):null}
  if(typeof value==='string'){const parsed=parseTextBody(value,false);return parsed?findActionPayload(parsed,depth+1,seen):null}
  if(typeof value!=='object'||seen.has(value))return null
  seen.add(value);if(isActionPayload(value))return value
  if(Array.isArray(value)){for(const item of value.slice(0,20)){const found=findActionPayload(item,depth+1,seen);if(found)return found}return null}
  for(const key of Object.keys(value).slice(0,60)){if(String(key).toLowerCase()==='headers')continue;const found=findActionPayload(value[key],depth+1,seen);if(found)return found}
  return null
}
function parseBody(event,context){
  const direct=findActionPayload(event);if(direct)return direct
  const fromContext=findActionPayload(context);if(fromContext)return fromContext
  if(!event)return {}
  if(Buffer.isBuffer(event)){const parsed=parseTextBody(event.toString('utf8'),false);return parsed&&typeof parsed==='object'?parsed:{}}
  if(typeof event==='string'){const parsed=parseTextBody(event,false);return parsed&&typeof parsed==='object'?parsed:{}}
  if(typeof event!=='object')return {}
  const candidates=[[event.body,!!event.isBase64Encoded],[event.data,false],[event.payload,false],[event.requestBody,false],[event.request&&event.request.body,false],[context&&context.httpContext&&context.httpContext.body,false]]
  for(const [candidate,isBase64] of candidates){if(candidate==null)continue;if(candidate&&typeof candidate==='object'&&!Buffer.isBuffer(candidate))return candidate;const parsed=Buffer.isBuffer(candidate)?parseTextBody(candidate.toString('utf8'),false):parseTextBody(candidate,isBase64);if(parsed&&typeof parsed==='object')return parsed}
  return event
}
function shape(value,depth=0,seen=new Set()){
  if(value==null)return value===null?'null':'undefined'
  if(Buffer.isBuffer(value))return {type:'buffer',length:value.length}
  if(typeof value==='string')return {type:'string',length:value.length}
  if(typeof value!=='object')return {type:typeof value}
  if(seen.has(value))return {type:'circular'}
  seen.add(value);if(Array.isArray(value))return {type:'array',length:value.length,first:value.length&&depth<2?shape(value[0],depth+1,seen):undefined}
  const keys=Object.keys(value).slice(0,40),out={type:'object',keys}
  if(depth<2){out.children={};for(const key of keys.slice(0,20)){const lower=String(key).toLowerCase();out.children[key]=(lower.includes('token')||lower.includes('code')||lower.includes('authorization')||lower.includes('cookie'))?{type:typeof value[key],redacted:true}:shape(value[key],depth+1,seen)}}
  return out
}
function headerMap(event,context){const raw=Object.assign({},event&&event.headers||{},context&&context.httpContext&&context.httpContext.headers||{}),out={};Object.keys(raw).forEach(k=>{out[String(k).toLowerCase()]=raw[k]});return out}
function clientFingerprint(event,context,body){const h=headerMap(event,context),forwarded=clean(h['x-forwarded-for']||h['x-real-ip']||'',200).split(',')[0],ip=forwarded||clean(context&&context.httpContext&&(context.httpContext.clientIp||context.httpContext.clientIP),120)||clean(event&&event.requestContext&&event.requestContext.identity&&event.requestContext.identity.sourceIp,120);return hash(`${ip}|${clean(h['user-agent'],300)}|${clean(body&&body.deviceId,160)}`).slice(0,40)}
function httpJson(statusCode,data){return {statusCode,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'},body:JSON.stringify(data)}}
async function rateLimitPair(key){const id=hash(key).slice(0,40),t=now();let row=null;try{row=firstDoc(await db.collection(ATTEMPTS).doc(id).get())}catch(e){};const windowStart=Number(row&&row.windowStart||0),count=Number(row&&row.count||0);if(windowStart&&t-windowStart<ATTEMPT_WINDOW_MS&&count>=ATTEMPT_LIMIT)throw new Error('PAIR_RATE_LIMITED');const next=t-windowStart>=ATTEMPT_WINDOW_MS||!windowStart?{windowStart:t,count:1}:{windowStart,count:count+1};await db.collection(ATTEMPTS).doc(id).set(Object.assign({},next,{updatedAt:db.serverDate(),expiresAt:t+ATTEMPT_WINDOW_MS}))}
async function createSession(owner,body){const token=crypto.randomBytes(32).toString('base64url'),id=hash(token),expiresAt=now()+SESSION_MS;await db.collection(SESSIONS).doc(id).set({ownerOpenId:owner,tokenHash:id,deviceId:clean(body&&body.deviceId,160),label:clean(body&&body.deviceLabel||'Web Desktop',80),createdAt:db.serverDate(),lastSeenAt:db.serverDate(),expiresAt,revoked:false});return {sessionToken:token,expiresAt}}
async function getSession(token){token=clean(token,500);if(token.length<20)return null;let row=null;try{row=firstDoc(await db.collection(SESSIONS).doc(hash(token)).get())}catch(e){};if(!row||row.revoked||!row.ownerOpenId)return null;if(Number(row.expiresAt||0)<now()){await db.collection(SESSIONS).doc(hash(token)).remove().catch(()=>{});return null}return row}
async function requireSession(token){const row=await getSession(token);if(!row)throw new Error('WEB_SESSION_REQUIRED');return row}
async function redeem(code,body,event,context){await rateLimitPair(clientFingerprint(event,context,body));code=clean(code,12);if(!/^\d{6}$/.test(code))throw new Error('PAIR_CODE_INVALID');let pair=null;try{pair=firstDoc(await db.collection(PAIRS).doc(code).get())}catch(e){};if(!pair)throw new Error('PAIR_CODE_NOT_FOUND');if(pair.used)throw new Error('PAIR_CODE_USED');if(Number(pair.expiresAt||0)<now())throw new Error('PAIR_CODE_EXPIRED');const session=await createSession(pair.ownerOpenId,body);await db.collection(PAIRS).doc(code).update({used:true,usedAt:db.serverDate(),sessionHash:hash(session.sessionToken).slice(0,32)}).catch(()=>{});return {linked:true,sessionToken:session.sessionToken,expiresAt:session.expiresAt}}
async function status(token){const row=await getSession(token);return {linked:!!row,expiresAt:row&&row.expiresAt||null}}
async function unlink(token){token=clean(token,500);if(token.length>=20)await db.collection(SESSIONS).doc(hash(token)).remove().catch(()=>{});return {unlinked:true}}

async function rawUsage(owner){let row=null;try{row=firstDoc(await db.collection(USAGE).doc(usageDocId(owner)).get())}catch(e){};return row||{}}
function walletFromRow(row){
  const hasSplit=row&&((row.aiCreditsBonusBalance!=null)||(row.aiCreditsPaidBalance!=null))
  let bonus=Math.max(0,Number(hasSplit?row.aiCreditsBonusBalance:(row&&row.aiCreditsBalance!=null?row.aiCreditsBalance:DEFAULT_AI_CREDITS)))
  const paid=Math.max(0,Number(row&&row.aiCreditsPaidBalance||0))
  const bonusExpiresAt=Number(row&&row.aiCreditsBonusExpiresAt||0)||null
  if(bonusExpiresAt&&bonusExpiresAt<=now())bonus=0
  return {bonus,paid,bonusExpiresAt,balance:bonus+paid}
}
function spaceState(row){
  const quotaBytes=Math.max(0,Number(row&&row.quotaBytes||0)),expiresAt=Number(row&&row.planExpiresAt||0)||null
  if(!quotaBytes)return {state:'free',graceUntil:null,active:false}
  if(!expiresAt||expiresAt>now())return {state:'active',graceUntil:expiresAt?expiresAt+SPACE_GRACE_MS:null,active:true}
  const graceUntil=expiresAt+SPACE_GRACE_MS
  return {state:graceUntil>now()?'grace':'expired',graceUntil,active:false}
}
function shapeUsage(row){
  const usedBytes=Math.max(0,Number(row&&row.usedBytes||0)),quotaBytes=Math.max(0,Number(row&&row.quotaBytes||0)),planExpiresAt=Number(row&&row.planExpiresAt||0)||null
  const space=spaceState(row),wallet=walletFromRow(row)
  return {
    usedBytes,quotaBytes,remainingBytes:Math.max(0,quotaBytes-usedBytes),plan:clean(row&&row.plan,80)||'free-text',planActive:space.active,planExpiresAt,spaceState:space.state,spaceGraceUntil:space.graceUntil,
    textSyncConsent:!!Number(row&&row.textSyncConsentAt||0),imageSyncConsent:!!Number(row&&row.imageSyncConsentAt||0),aiVisionConsent:!!Number(row&&row.aiVisionConsentAt||0),
    aiCreditsBalance:wallet.balance,aiCreditsBonusBalance:wallet.bonus,aiCreditsPaidBalance:wallet.paid,aiCreditsBonusExpiresAt:wallet.bonusExpiresAt,
    aiCreditsLifetimeEarned:Math.max(0,Number(row&&row.aiCreditsLifetimeEarned||0)),aiCreditsLifetimeSpent:Math.max(0,Number(row&&row.aiCreditsLifetimeSpent||0)),
    aiCreditPolicy:{usageBased:true,inputCreditsPerMillion:AI_INPUT_CREDITS_PER_MILLION,outputCreditsPerMillion:AI_OUTPUT_CREDITS_PER_MILLION,minRequestCredits:AI_MIN_REQUEST_CREDITS,maxReserveCredits:AI_MAX_RESERVE_CREDITS,freeInitialCredits:DEFAULT_AI_CREDITS,trainingRewardPerImage:TRAINING_REWARD_PER_IMAGE,trainingRewardRequiresReview:true},
    imageAutoUpload:false
  }
}
async function loadUsage(owner){return shapeUsage(await rawUsage(owner))}
function cleanUsageForWrite(row,owner){const base=Object.assign({ownerOpenId:owner,usedBytes:Number(row&&row.usedBytes||0),quotaBytes:Number(row&&row.quotaBytes||0),plan:row&&row.plan||'free-text',createdAt:row&&row.createdAt||db.serverDate()},row||{});delete base._id;delete base._openid;return base}
async function patchUsage(owner,patch){const id=usageDocId(owner),current=await rawUsage(owner),base=Object.assign(cleanUsageForWrite(current,owner),patch,{ownerOpenId:owner,updatedAt:db.serverDate()});await db.collection(USAGE).doc(id).set(base);return shapeUsage(base)}
async function setPreferences(token,body){const session=await requireSession(token),t=now(),current=await rawUsage(session.ownerOpenId),patch={textSyncConsentAt:body.textSync===true?(Number(current.textSyncConsentAt||0)||t):0,imageSyncConsentAt:body.imageSync===true?(Number(current.imageSyncConsentAt||0)||t):0,aiVisionConsentAt:body.aiVision===true?(Number(current.aiVisionConsentAt||0)||t):0};return patchUsage(session.ownerOpenId,patch)}
function requireTextConsent(usage){if(!usage.textSyncConsent)throw new Error('TEXT_SYNC_CONSENT_REQUIRED')}
function requireImageAccess(usage,extraBytes=0){if(!usage.imageSyncConsent)throw new Error('IMAGE_SYNC_CONSENT_REQUIRED');if(!usage.planActive)throw new Error('SPACE_PLAN_REQUIRED');if(Math.max(0,Number(extraBytes||0))>usage.remainingBytes)throw new Error('CLOUD_STORAGE_QUOTA_EXCEEDED')}
function requireAiConsent(usage){if(!usage.imageSyncConsent)throw new Error('IMAGE_SYNC_CONSENT_REQUIRED');if(!usage.aiVisionConsent)throw new Error('AI_VISION_CONSENT_REQUIRED')}
function requireAiCloudAccess(usage){requireAiConsent(usage);if(usage.spaceState!=='active'&&usage.spaceState!=='grace')throw new Error('SPACE_PLAN_REQUIRED')}
async function addUsage(owner,delta){const value=Number(delta||0);if(!value)return loadUsage(owner);const id=usageDocId(owner),row=await rawUsage(owner);if(Object.keys(row).length){await db.collection(USAGE).doc(id).update({usedBytes:_.inc(value),updatedAt:db.serverDate()})}else{await db.collection(USAGE).doc(id).set({ownerOpenId:owner,usedBytes:Math.max(0,value),quotaBytes:0,plan:'free-text',aiCreditsBalance:DEFAULT_AI_CREDITS,aiCreditsBonusBalance:DEFAULT_AI_CREDITS,aiCreditsPaidBalance:0,createdAt:db.serverDate(),updatedAt:db.serverDate()})}const latest=await rawUsage(owner);if(Number(latest.usedBytes||0)<0)await db.collection(USAGE).doc(id).update({usedBytes:0,updatedAt:db.serverDate()});return loadUsage(owner)}

async function reserveAiCredits(token,body){
  const session=await requireSession(token),owner=session.ownerOpenId,reserveCost=integer(body&&body.reserveCost,AI_MIN_REQUEST_CREDITS,AI_MAX_RESERVE_CREDITS)
  const chargeId=`chg_${now()}_${crypto.randomBytes(8).toString('hex')}`,usageId=usageDocId(owner),chargeDoc=aiChargeDocId(owner,chargeId)
  const tx=await db.startTransaction()
  try{
    const row=firstDoc(await tx.collection(USAGE).doc(usageId).get())||{},wallet=walletFromRow(row)
    if(wallet.balance<reserveCost)throw new Error('AI_CREDIT_EXHAUSTED')
    const reservedBonus=Math.min(wallet.bonus,reserveCost),reservedPaid=reserveCost-reservedBonus
    const next=Object.assign(cleanUsageForWrite(row,owner),{aiCreditsBonusBalance:wallet.bonus-reservedBonus,aiCreditsPaidBalance:wallet.paid-reservedPaid,aiCreditsBalance:wallet.balance-reserveCost,updatedAt:db.serverDate()})
    await tx.collection(USAGE).doc(usageId).set(next)
    await tx.collection(AI_CHARGES).doc(chargeDoc).set({chargeId,ownerOpenId:owner,reservedCost,reservedBonus,reservedPaid,status:'reserved',createdAt:db.serverDate(),clientCreatedAt:now()})
    await tx.collection(AI_LEDGER).doc(aiLedgerDocId(owner,chargeId,'reserve')).set({ownerOpenId:owner,chargeId,type:'reserve',deltaCredits:-reserveCost,bonusDelta:-reservedBonus,paidDelta:-reservedPaid,createdAt:db.serverDate()})
    await tx.commit()
    return {chargeId,reservedCost,balance:wallet.balance-reserveCost,policy:shapeUsage(next).aiCreditPolicy}
  }catch(err){await tx.rollback().catch(()=>{});throw err}
}
async function settleAiCredits(token,body){
  const session=await requireSession(token),owner=session.ownerOpenId,chargeId=clean(body&&body.chargeId,160);if(!chargeId)throw new Error('AI_CHARGE_REQUIRED')
  const tx=await db.startTransaction(),chargeDoc=aiChargeDocId(owner,chargeId),usageId=usageDocId(owner)
  try{
    const charge=firstDoc(await tx.collection(AI_CHARGES).doc(chargeDoc).get())
    if(!charge||charge.ownerOpenId!==owner)throw new Error('AI_CHARGE_NOT_FOUND')
    if(charge.status==='settled'){await tx.rollback().catch(()=>{});return {settled:true,cost:Number(charge.actualCost||0),usage:await loadUsage(owner)}}
    if(charge.status!=='reserved')throw new Error('AI_CHARGE_NOT_SETTLEABLE')
    const reserved=integer(charge.reservedCost,AI_MIN_REQUEST_CREDITS,AI_MAX_RESERVE_CREDITS),requestedActual=integer(body&&body.actualCost,AI_MIN_REQUEST_CREDITS,AI_MAX_RESERVE_CREDITS),actual=Math.min(reserved,requestedActual)
    const reservedBonus=Math.max(0,Number(charge.reservedBonus||0)),reservedPaid=Math.max(0,Number(charge.reservedPaid||0)),actualBonus=Math.min(reservedBonus,actual),actualPaid=Math.max(0,actual-actualBonus)
    const refundBonus=Math.max(0,reservedBonus-actualBonus),refundPaid=Math.max(0,reservedPaid-actualPaid)
    const row=firstDoc(await tx.collection(USAGE).doc(usageId).get())||{},wallet=walletFromRow(row),nextBonus=wallet.bonus+refundBonus,nextPaid=wallet.paid+refundPaid
    const next=Object.assign(cleanUsageForWrite(row,owner),{aiCreditsBonusBalance:nextBonus,aiCreditsPaidBalance:nextPaid,aiCreditsBalance:nextBonus+nextPaid,aiCreditsLifetimeSpent:Math.max(0,Number(row.aiCreditsLifetimeSpent||0))+actual,updatedAt:db.serverDate()})
    await tx.collection(USAGE).doc(usageId).set(next)
    await tx.collection(AI_CHARGES).doc(chargeDoc).update({status:'settled',actualCost:actual,inputTokens:integer(body&&body.inputTokens,0,10000000),outputTokens:integer(body&&body.outputTokens,0,10000000),settledAt:db.serverDate(),pricingCapped:requestedActual>reserved})
    await tx.collection(AI_LEDGER).doc(aiLedgerDocId(owner,chargeId,'settle')).set({ownerOpenId:owner,chargeId,type:'settle',actualCost:actual,deltaCredits:refundBonus+refundPaid,bonusDelta:refundBonus,paidDelta:refundPaid,inputTokens:integer(body&&body.inputTokens,0,10000000),outputTokens:integer(body&&body.outputTokens,0,10000000),createdAt:db.serverDate()})
    await tx.commit()
    return {settled:true,cost:actual,pricingCapped:requestedActual>reserved,usage:shapeUsage(next)}
  }catch(err){await tx.rollback().catch(()=>{});throw err}
}
async function refundAiCredits(token,body){
  const session=await requireSession(token),owner=session.ownerOpenId,chargeId=clean(body&&body.chargeId,160);if(!chargeId)throw new Error('AI_CHARGE_REQUIRED')
  const tx=await db.startTransaction(),chargeDoc=aiChargeDocId(owner,chargeId),usageId=usageDocId(owner)
  try{
    const charge=firstDoc(await tx.collection(AI_CHARGES).doc(chargeDoc).get())
    if(!charge||charge.ownerOpenId!==owner){await tx.rollback().catch(()=>{});return {refunded:false,usage:await loadUsage(owner)}}
    if(charge.status==='refunded'){await tx.rollback().catch(()=>{});return {refunded:false,usage:await loadUsage(owner)}}
    if(charge.status!=='reserved')throw new Error('AI_CHARGE_NOT_REFUNDABLE')
    const row=firstDoc(await tx.collection(USAGE).doc(usageId).get())||{},wallet=walletFromRow(row),reservedBonus=Math.max(0,Number(charge.reservedBonus||0)),reservedPaid=Math.max(0,Number(charge.reservedPaid||0)),nextBonus=wallet.bonus+reservedBonus,nextPaid=wallet.paid+reservedPaid
    const next=Object.assign(cleanUsageForWrite(row,owner),{aiCreditsBonusBalance:nextBonus,aiCreditsPaidBalance:nextPaid,aiCreditsBalance:nextBonus+nextPaid,updatedAt:db.serverDate()})
    await tx.collection(USAGE).doc(usageId).set(next)
    await tx.collection(AI_CHARGES).doc(chargeDoc).update({status:'refunded',refundedAt:db.serverDate()})
    await tx.collection(AI_LEDGER).doc(aiLedgerDocId(owner,chargeId,'refund')).set({ownerOpenId:owner,chargeId,type:'refund',deltaCredits:reservedBonus+reservedPaid,bonusDelta:reservedBonus,paidDelta:reservedPaid,createdAt:db.serverDate()})
    await tx.commit()
    return {refunded:true,usage:shapeUsage(next)}
  }catch(err){await tx.rollback().catch(()=>{});throw err}
}

async function resolveImageUrls(records){const fileIDs=[];for(const r of records){for(const item of (Array.isArray(r.imageMeta)?r.imageMeta:[])){if(item&&item.cloudFileID&&!fileIDs.includes(item.cloudFileID))fileIDs.push(item.cloudFileID)}}if(!fileIDs.length)return {};const map={};try{const res=await app.getTempFileURL({fileList:fileIDs});for(const item of (res&&res.fileList)||[]){if(item&&item.fileID)map[item.fileID]=item.tempFileURL||item.download_url||''}}catch(err){console.warn('[webDiary] temp URL failed',err&&err.message)}return map}
async function snapshot(token){const session=await requireSession(token),owner=session.ownerOpenId,usage=await loadUsage(owner);requireTextConsent(usage);const [cellsRes,recordsRes]=await Promise.all([db.collection(CELLS).where({ownerOpenId:owner}).limit(1000).get(),db.collection(RECORDS).where({ownerOpenId:owner}).limit(1000).get()]);await db.collection(SESSIONS).doc(session.tokenHash).update({lastSeenAt:db.serverDate()}).catch(()=>{});const cells=(cellsRes.data||[]).map(stripServer),records=(recordsRes.data||[]).map(stripServer),imageUrls=await resolveImageUrls(records);return {cells,records,imageUrls,usage,syncPolicy:{textSyncConsent:usage.textSyncConsent,imageSyncConsent:usage.imageSyncConsent,aiVisionConsent:usage.aiVisionConsent},imagePolicy:{localByDefault:true,manualCloudUpload:true,webShowsCloudOnly:true}}}
async function pushSnapshot(token,body){const session=await requireSession(token),owner=session.ownerOpenId,usage=await loadUsage(owner);requireTextConsent(usage);const cells=Array.isArray(body.cells)?body.cells.slice(0,500):[],records=Array.isArray(body.records)?body.records.slice(0,1000):[];for(const raw of cells){const safe=safeCell(raw),id=safe.id;await db.collection(CELLS).doc(`${legacyHash(owner).slice(0,12)}_${legacyHash(id).slice(0,20)}`).set(Object.assign({},safe,{ownerOpenId:owner,localId:id,cloudUpdatedAt:db.serverDate(),clientUpdatedAt:Number(safe.updatedAt||safe.createdAt||now())}))}for(const raw of records){const safe=safeRecordText(raw),id=safe.id,docId=`${legacyHash(owner).slice(0,12)}_${legacyHash(id).slice(0,20)}`;let existing={};try{existing=firstDoc(await db.collection(RECORDS).doc(docId).get())||{}}catch(e){};const preserved={imageMeta:Array.isArray(existing.imageMeta)?existing.imageMeta:[],tiffFiles:Array.isArray(existing.tiffFiles)?existing.tiffFiles:[]},cleanExisting=clone(existing);delete cleanExisting._id;delete cleanExisting._openid;await db.collection(RECORDS).doc(docId).set(Object.assign({},cleanExisting,safe,preserved,{ownerOpenId:owner,localId:id,cloudUpdatedAt:db.serverDate(),clientUpdatedAt:Number(safe.updatedAt||safe.createdAt||now())}))}return {cells:cells.length,records:records.length,imagesUploaded:0}}
async function spaceStatus(token){const session=await requireSession(token);return loadUsage(session.ownerOpenId)}

function parseVisionPayload(body){const mime=clean(body&&body.mime,80),base64=clean(body&&body.base64,8*1024*1024),name=clean(body&&body.name,180)||'microscopy-image';if(!/^image\/(jpeg|png|webp)$/.test(mime))throw new Error('AI_IMAGE_FORMAT_UNSUPPORTED');if(!/^[A-Za-z0-9+/=]+$/.test(base64))throw new Error('AI_IMAGE_FORMAT_UNSUPPORTED');const bytes=Buffer.from(base64,'base64');if(!bytes.length)throw new Error('AI_IMAGE_EMPTY');if(bytes.length>MAX_VISION_BYTES)throw new Error('AI_IMAGE_TOO_LARGE');const declared=Math.max(0,Number(body&&body.size||0));if(declared&&Math.abs(declared-bytes.length)>8)throw new Error('AI_IMAGE_SIZE_MISMATCH');return {mime,bytes,size:bytes.length,name}}
async function prepareVisionImage(token,body){
  const session=await requireSession(token),owner=session.ownerOpenId,usage=await loadUsage(owner),image=parseVisionPayload(body);requireAiConsent(usage);requireImageAccess(usage,image.size)
  const ext=image.mime==='image/png'?'png':image.mime==='image/webp'?'webp':'jpg',assetId=`ai_${now()}_${crypto.randomBytes(6).toString('hex')}`,cloudPath=`cell-diary-ai/${legacyHash(owner).slice(0,16)}/${assetId}.${ext}`
  let fileID=''
  try{
    const uploaded=await app.uploadFile({cloudPath,fileContent:image.bytes});fileID=clean(uploaded&&uploaded.fileID,1000);if(!fileID)throw new Error('CLOUD_IMAGE_UPLOAD_FAILED')
    await db.collection(AI_ASSETS).doc(visionAssetDocId(owner,assetId)).set({assetId,ownerOpenId:owner,fileID,size:image.size,mime:image.mime,name:image.name,createdAt:db.serverDate(),clientCreatedAt:now()})
    const nextUsage=await addUsage(owner,image.size),urlRes=await app.getTempFileURL({fileList:[fileID]}),row=(urlRes&&urlRes.fileList||[])[0],url=row&&(row.tempFileURL||row.download_url)||''
    if(!url)throw new Error('AI_CLOUD_IMAGE_URL_MISSING')
    return {assetId,fileID,url,size:image.size,usage:nextUsage}
  }catch(err){if(fileID)await app.deleteFile({fileList:[fileID]}).catch(()=>{});await db.collection(AI_ASSETS).doc(visionAssetDocId(owner,assetId)).remove().catch(()=>{});throw err}
}
async function fileOwnedByUser(owner,fileID){const records=(await db.collection(RECORDS).where({ownerOpenId:owner}).limit(1000).get()).data||[];for(const record of records){if((Array.isArray(record.imageMeta)?record.imageMeta:[]).some(item=>item&&item.cloudFileID===fileID))return true}const ai=(await db.collection(AI_ASSETS).where({ownerOpenId:owner,fileID}).limit(1).get()).data||[];return ai.length>0}
async function authorizeVisionImage(token,body){const session=await requireSession(token),owner=session.ownerOpenId,usage=await loadUsage(owner);requireAiCloudAccess(usage);const fileID=clean(body&&body.fileID,1000);if(!fileID)throw new Error('AI_CLOUD_IMAGE_REQUIRED');if(!(await fileOwnedByUser(owner,fileID)))throw new Error('AI_CLOUD_IMAGE_ACCESS_DENIED');const res=await app.getTempFileURL({fileList:[fileID]}),row=(res&&res.fileList||[])[0],url=row&&(row.tempFileURL||row.download_url)||'';if(!url)throw new Error('AI_CLOUD_IMAGE_URL_MISSING');return {fileID,url}}
async function deleteVisionImage(token,body){const session=await requireSession(token),owner=session.ownerOpenId,assetId=clean(body&&body.assetId,160);if(!assetId)throw new Error('AI_ASSET_REQUIRED');const id=visionAssetDocId(owner,assetId);let row=null;try{row=firstDoc(await db.collection(AI_ASSETS).doc(id).get())}catch(e){};if(!row||row.ownerOpenId!==owner)return {deleted:false,usage:await loadUsage(owner)};if(row.fileID)await app.deleteFile({fileList:[row.fileID]}).catch(()=>{});await db.collection(AI_ASSETS).doc(id).remove().catch(()=>{});const usage=await addUsage(owner,-Math.max(0,Number(row.size||0)));return {deleted:true,usage}}

async function contributionFingerprint(fileID){const downloaded=await app.downloadFile({fileID}),buffer=downloaded&&downloaded.fileContent;if(!Buffer.isBuffer(buffer)||!buffer.length)throw new Error('TRAINING_IMAGE_DOWNLOAD_FAILED');if(buffer.length>MAX_CONTRIBUTION_BYTES)throw new Error('TRAINING_IMAGE_TOO_LARGE');return {contentHash:hash(buffer),size:buffer.length}}
async function contributeImages(token,body){
  const session=await requireSession(token),owner=session.ownerOpenId;if(body&&body.trainingConsent!==true)throw new Error('TRAINING_CONSENT_REQUIRED')
  const fileIDs=[...new Set((Array.isArray(body&&body.fileIDs)?body.fileIDs:[]).map(item=>clean(item,1000)).filter(Boolean))].slice(0,20);if(!fileIDs.length)throw new Error('TRAINING_IMAGE_REQUIRED')
  let accepted=0,pending=0,duplicates=0
  for(const fileID of fileIDs){
    if(!(await fileOwnedByUser(owner,fileID)))throw new Error('TRAINING_IMAGE_ACCESS_DENIED')
    const fingerprint=await contributionFingerprint(fileID),id=contributionDocId(owner,fingerprint.contentHash);let existing=null;try{existing=firstDoc(await db.collection(AI_CONTRIBUTIONS).doc(id).get())}catch(e){}
    const base=Object.assign({},existing||{});delete base._id;delete base._openid
    const alreadyKnown=!!existing,reviewStatus=existing&&existing.reviewStatus==='approved'?'approved':'pending'
    await db.collection(AI_CONTRIBUTIONS).doc(id).set(Object.assign({},base,{ownerOpenId:owner,fileID,contentHash:fingerprint.contentHash,size:fingerprint.size,consentAt:Number(existing&&existing.consentAt||0)||now(),lastConsentAt:now(),revokedAt:0,reviewStatus,proposedRewardCredits:TRAINING_REWARD_PER_IMAGE,rewardedCredits:Math.max(0,Number(existing&&existing.rewardedCredits||0)),updatedAt:db.serverDate()}))
    accepted++;if(reviewStatus==='pending')pending++;if(alreadyKnown)duplicates++
  }
  return {accepted,pending,duplicates,rewardedCredits:0,usage:await loadUsage(owner)}
}
async function revokeContribution(token,body){const session=await requireSession(token),owner=session.ownerOpenId,fileIDs=[...new Set((Array.isArray(body&&body.fileIDs)?body.fileIDs:[]).map(item=>clean(item,1000)).filter(Boolean))].slice(0,50);let revoked=0;for(const fileID of fileIDs){const res=await db.collection(AI_CONTRIBUTIONS).where({ownerOpenId:owner,fileID}).limit(5).get();for(const row of res.data||[]){await db.collection(AI_CONTRIBUTIONS).doc(row._id).update({revokedAt:now(),updatedAt:db.serverDate()});revoked++}}return {revoked}}
async function contributionStatus(token){const session=await requireSession(token),owner=session.ownerOpenId,res=await db.collection(AI_CONTRIBUTIONS).where({ownerOpenId:owner}).limit(500).get();return {items:(res.data||[]).map(row=>({fileID:row.fileID,consentAt:Number(row.consentAt||0),revokedAt:Number(row.revokedAt||0),reviewStatus:clean(row.reviewStatus,40)||'pending',proposedRewardCredits:Math.max(0,Number(row.proposedRewardCredits||0)),rewardedCredits:Math.max(0,Number(row.rewardedCredits||0))}))}}

exports.main=async(event,context)=>{
  try{
    await ensureCollections()
    const body=parseBody(event,context),action=clean(body&&body.action,40),token=clean(body&&body.sessionToken,500)
    let result
    if(action==='redeemPairCode')result=await redeem(body.code,body,event,context)
    else if(action==='status')result=await status(token)
    else if(action==='unlink')result=await unlink(token)
    else if(action==='snapshot')result=await snapshot(token)
    else if(action==='pushSnapshot')result=await pushSnapshot(token,body)
    else if(action==='spaceStatus')result=await spaceStatus(token)
    else if(action==='setPreferences')result=await setPreferences(token,body)
    else if(action==='prepareVisionImage')result=await prepareVisionImage(token,body)
    else if(action==='authorizeVisionImage')result=await authorizeVisionImage(token,body)
    else if(action==='deleteVisionImage')result=await deleteVisionImage(token,body)
    else if(action==='reserveAiCredits')result=await reserveAiCredits(token,body)
    else if(action==='settleAiCredits')result=await settleAiCredits(token,body)
    else if(action==='refundAiCredits')result=await refundAiCredits(token,body)
    else if(action==='contributeImages')result=await contributeImages(token,body)
    else if(action==='revokeContribution')result=await revokeContribution(token,body)
    else if(action==='contributionStatus')result=await contributionStatus(token)
    else{const debug={event:shape(event),context:shape(context),parsed:shape(body)};console.warn('[webDiary] unknown action shape=',JSON.stringify(debug));return httpJson(400,{success:false,error:'UNKNOWN_ACTION',debug})}
    return httpJson(200,{success:true,result})
  }catch(err){
    console.error('[webDiary]',err)
    const code=err&&err.message?err.message:'WEB_DIARY_FAILED'
    const statusCode=code==='PAIR_RATE_LIMITED'?429:(code==='WEB_SESSION_REQUIRED'?401:(code.includes('CONSENT_REQUIRED')||code==='SPACE_PLAN_REQUIRED'||code==='CLOUD_STORAGE_QUOTA_EXCEEDED'||code==='AI_CREDIT_EXHAUSTED'?403:400))
    return httpJson(statusCode,{success:false,error:code})
  }
}
