const cloud=require('wx-server-sdk')
const fetch=require('node-fetch')
const {buildSignedVirtualPayment,createOutTradeNo,normalizeProducts}=require('./virtual-pay-core')

cloud.init({env:cloud.DYNAMIC_CURRENT_ENV})
const db=cloud.database()
const USAGE='cell_diary_storage_usage'
const ORDERS='cell_diary_virtual_pay_orders'
const DEFAULT_AI_CREDITS=30
const SPACE_GRACE_MS=45*24*60*60*1000
let collectionsReady=false

let queryService
function paymentQuery(){
  if(!queryService){const tcb=require('@cloudbase/node-sdk');queryService=require('./payment-query').createPaymentQuery({db:tcb.init({env:tcb.SYMBOL_CURRENT_ENV}).database()})}
  return queryService
}
function hash(value){return require('crypto').createHash('sha256').update(String(value||'')).digest('hex').slice(0,32)}
function clean(value,max=200){return String(value==null?'':value).trim().slice(0,max)}
function integer(value,min=0,max=Number.MAX_SAFE_INTEGER){const n=Math.floor(Number(value||0));return Math.max(min,Math.min(max,Number.isFinite(n)?n:min))}
function now(){return Date.now()}
function firstDoc(res){const data=res&&res.data;return Array.isArray(data)?(data[0]||null):(data||null)}
function isCollectionExistsError(err){const text=String(err&&((err.code||'')+' '+(err.message||err.errMsg||''))||'').toLowerCase();return text.includes('already exist')||text.includes('collection exist')||text.includes('resourceexist')||text.includes('table exist')||text.includes('409')}
async function ensureCollections(){
  if(collectionsReady)return
  if(typeof db.createCollection!=='function'){collectionsReady=true;return}
  for(const name of [ORDERS]){try{await db.createCollection(name)}catch(err){if(!isCollectionExistsError(err))throw err}}
  collectionsReady=true
}
async function rawUsage(owner){let row=null;try{row=(await db.collection(USAGE).doc(hash(owner)).get()).data}catch(e){};return row||{}}
function wallet(row){
  row=row||{}
  const hasSplit=(row.aiCreditsBonusBalance!=null)||(row.aiCreditsPaidBalance!=null)
  let bonus=Math.max(0,Number(hasSplit?row.aiCreditsBonusBalance:(row.aiCreditsBalance!=null?row.aiCreditsBalance:DEFAULT_AI_CREDITS)))
  const paid=Math.max(0,Number(row.aiCreditsPaidBalance||0)),bonusExpiresAt=Number(row.aiCreditsBonusExpiresAt||0)||null
  if(bonusExpiresAt&&bonusExpiresAt<=now())bonus=0
  return {bonus,paid,balance:bonus+paid,bonusExpiresAt}
}
function space(row){
  row=row||{}
  const quotaBytes=Math.max(0,Number(row.quotaBytes||0)),expiresAt=Number(row.planExpiresAt||0)||null
  if(!quotaBytes)return {state:'free',active:false,graceUntil:null}
  if(!expiresAt||expiresAt>now())return {state:'active',active:true,graceUntil:expiresAt?expiresAt+SPACE_GRACE_MS:null}
  const graceUntil=expiresAt+SPACE_GRACE_MS
  return {state:graceUntil>now()?'grace':'expired',active:false,graceUntil}
}
function shapeUsage(row){
  row=row||{}
  const usedBytes=Math.max(0,Number(row.usedBytes||0)),quotaBytes=Math.max(0,Number(row.quotaBytes||0)),planExpiresAt=Number(row.planExpiresAt||0)||null,w=wallet(row),s=space(row)
  return {
    usedBytes,quotaBytes,remainingBytes:Math.max(0,quotaBytes-usedBytes),plan:clean(row.plan,80)||'free-text',planActive:s.active,planExpiresAt,spaceState:s.state,spaceGraceUntil:s.graceUntil,
    aiCreditsBalance:w.balance,aiCreditsBonusBalance:w.bonus,aiCreditsPaidBalance:w.paid,aiCreditsBonusExpiresAt:w.bonusExpiresAt,
    aiCreditsLifetimeEarned:Math.max(0,Number(row.aiCreditsLifetimeEarned||0)),aiCreditsLifetimeSpent:Math.max(0,Number(row.aiCreditsLifetimeSpent||0))
  }
}
function paymentConfig(){
  let raw=[]
  try{
    const encoded=process.env.VIRTUAL_PAY_PRODUCTS_B64
    if(encoded){
      const bytes=Buffer.from(encoded,'base64')
      if(bytes.toString('base64')!==encoded)throw new Error('INVALID_PRODUCTS_B64')
      raw=JSON.parse(bytes.toString('utf8'))
    }else raw=JSON.parse(process.env.VIRTUAL_PAY_PRODUCTS_JSON||'[]')
  }catch(e){}
  const products=normalizeProducts(raw)
  const offerId=clean(process.env.VIRTUAL_PAY_OFFER_ID,80)
  const appKey=clean(process.env.VIRTUAL_PAY_APP_KEY,500)
  const env=Number(process.env.VIRTUAL_PAY_ENV||'0')
  const currencyType=clean(process.env.VIRTUAL_PAY_CURRENCY||'CNY',12)||'CNY'
  const enabled=env===0&&currencyType==='CNY'&&String(process.env.VIRTUAL_PAY_ENABLED||'')==='1'&&!!offerId&&!!appKey&&products.length>0
  return {enabled,products,offerId,appKey,env,currencyType}
}
function publicProducts(products){return products.map(item=>({productId:item.productId,label:item.label,description:item.description,priceText:item.priceText,kind:item.kind,benefitText:item.benefitText}))}
const SESSION_ERRORS={
  40125:'PAYMENT_APP_SECRET_INVALID',40013:'PAYMENT_APP_ID_INVALID',
  40029:'PAYMENT_LOGIN_CODE_INVALID',40163:'PAYMENT_LOGIN_CODE_USED',45011:'PAYMENT_LOGIN_RATE_LIMITED'
}
async function resolveSessionKey(loginCode,wxContext,owner,loginAppId){
  if(typeof loginCode!=='string'||!loginCode.trim()||loginCode.length>200)throw new Error('PAYMENT_LOGIN_CODE_REQUIRED')
  const appid=clean(wxContext&&wxContext.APPID,200)
  const configuredAppid=clean(process.env.WECHAT_MINIPROGRAM_APP_ID,200)
  if(!appid)throw new Error('PAYMENT_APP_ID_REQUIRED')
  if((configuredAppid&&configuredAppid!==appid)||(loginAppId&&loginAppId!==appid))throw new Error('PAYMENT_APP_ID_MISMATCH')
  const secret=String(process.env.WECHAT_MINIPROGRAM_APP_SECRET||'').trim()
  if(!secret)throw new Error('PAYMENT_APP_SECRET_REQUIRED')
  // Exactly one exchange. Never try a second provider with an already consumed code.
  const diagnostic={codeLength:loginCode.length,codeHash:hash(loginCode).slice(0,12),appidHash:hash(appid).slice(0,12),secretLength:secret.length}
  console.info('[aiAccount] session exchange',diagnostic)
  const url='https://api.weixin.qq.com/sns/jscode2session?appid='+encodeURIComponent(appid)+'&secret='+encodeURIComponent(secret)+'&js_code='+encodeURIComponent(loginCode)+'&grant_type=authorization_code'
  let response,body
  try{
    response=await fetch(url,{method:'GET',timeout:7000,redirect:'error'})
    if(!response.ok)throw new Error('HTTP')
    body=await response.json()
  }catch(_){throw new Error('PAYMENT_SESSION_NETWORK_ERROR')}
  if(body&&body.errcode){
    const code=Number(body.errcode)
    console.warn('[aiAccount] session rejected',{...diagnostic,wechatCode:Number.isFinite(code)?code:0})
    throw new Error(SESSION_ERRORS[code]||'PAYMENT_SESSION_EXCHANGE_FAILED')
  }
  const sessionKey=clean(body&&body.session_key,500),openid=clean(body&&body.openid,200)
  if(!sessionKey||!openid)throw new Error('PAYMENT_SESSION_RESPONSE_INVALID')
  if(openid!==owner)throw new Error('PAYMENT_IDENTITY_MISMATCH')
  console.info('[aiAccount] session accepted',{codeHash:diagnostic.codeHash,sessionLength:sessionKey.length,ownerHash:hash(owner).slice(0,12)})
  return sessionKey
}
function orderDocId(outTradeNo){return hash(`pay|${outTradeNo}`)}
function orderView(row){
  if(!row)return null
  const grant=row.grant||{}
  return {outTradeNo:clean(row.outTradeNo,80),productId:clean(row.productId,80),label:clean(row.label,80),priceCents:integer(row.priceCents,0),priceText:clean(row.priceText,40),status:clean(row.status,40)||'pending',createdAt:Number(row.clientCreatedAt||0),paidAt:Number(row.paidAt||0)||null,fulfilledAt:Number(row.fulfilledAt||0)||null,transactionId:clean(row.transactionId,120),refundRecordedAt:Number(row.refundRecordedAt||0)||null,refundFee:integer(row.refundFee,0),grant:{aiPaidCredits:integer(grant.aiPaidCredits,0),spaceBytes:integer(grant.spaceBytes,0),spaceDays:integer(grant.spaceDays,0)}}
}
async function listOrders(owner,event){
  await ensureCollections()
  const command=db.command,pageSize=10
  let filter={ownerOpenId:owner}
  if(event.cursor){
    let cursor
    try{
      if(typeof event.cursor!=='string'||event.cursor.length>300)throw Error()
      cursor=JSON.parse(Buffer.from(event.cursor,'base64url').toString('utf8'))
      if(!Number.isSafeInteger(cursor.at)||cursor.at<0||!/^[a-f0-9]{32}$/.test(cursor.id))throw Error()
    }catch(_){throw Error('PAYMENT_CURSOR_INVALID')}
    filter=command.and([{ownerOpenId:owner},command.or([{clientCreatedAt:command.lt(cursor.at)},{clientCreatedAt:cursor.at,_id:command.lt(cursor.id)}])])
  }
  // Stable keyset pagination: new orders cannot shift older pages or expose another owner.
  const res=await db.collection(ORDERS).where(filter).orderBy('clientCreatedAt','desc').orderBy('_id','desc').limit(pageSize+1).get()
  const rows=res.data||[],items=rows.slice(0,pageSize),last=items[items.length-1]
  return {items:items.map(orderView),nextCursor:rows.length>pageSize?Buffer.from(JSON.stringify({at:last.clientCreatedAt,id:last._id})).toString('base64url'):''}
}
async function createOrder(owner,event,wxContext){
  await ensureCollections()
  const config=paymentConfig();if(!config.enabled)throw new Error('PAYMENT_NOT_CONFIGURED')
  const productId=clean(event&&event.productId,64),product=config.products.find(item=>item.productId===productId);if(!product)throw new Error('PAYMENT_PRODUCT_INVALID')
  const sessionKey=await resolveSessionKey(event&&event.loginCode,wxContext,owner,event&&event.loginAppId)
  let outTradeNo=createOutTradeNo('cd')
  let docId=orderDocId(outTradeNo)
  for(let i=0;i<3;i++){
    try{const existing=firstDoc(await db.collection(ORDERS).doc(docId).get());if(existing){outTradeNo=createOutTradeNo('cd');docId=orderDocId(outTradeNo);continue}}catch(e){}
    break
  }
  const signed=buildSignedVirtualPayment({offerId:config.offerId,appKey:config.appKey,sessionKey,product,outTradeNo,env:config.env,currencyType:config.currencyType})
  const order={
    ownerOpenId:owner,outTradeNo,productId:product.productId,label:product.label,priceCents:product.priceCents,priceText:product.priceText,kind:product.kind,grant:product.grant,
    env:config.env,currencyType:config.currencyType,offerId:config.offerId,status:'pending',lastReconcileAt:now(),clientCreatedAt:now(),createdAt:db.serverDate(),updatedAt:db.serverDate()
  }
  await db.collection(ORDERS).doc(docId).set({data:order})
  return signed
}
async function getOrderStatus(owner,event){
  await ensureCollections()
  const outTradeNo=clean(event&&event.outTradeNo,80);if(!outTradeNo)throw new Error('PAYMENT_ORDER_REQUIRED')
  let row=null;try{row=firstDoc(await db.collection(ORDERS).doc(orderDocId(outTradeNo)).get())}catch(e){}
  if(!row||row.ownerOpenId!==owner)throw new Error('PAYMENT_ORDER_NOT_FOUND')
  if(process.env.VIRTUAL_PAY_RECONCILE_ENABLED==='1'&&(row.status==='pending'||row.deliveryAckPending)){
    try{await paymentQuery().reconcile(row,owner);row=firstDoc(await db.collection(ORDERS).doc(orderDocId(outTradeNo)).get())||row}catch(_){console.warn('[aiAccount] order reconciliation unavailable',{orderHash:hash(outTradeNo)})}
  }
  return orderView(row)
}
async function recentOrders(owner){
  await ensureCollections()
  try{
    const res=await db.collection(ORDERS).where({ownerOpenId:owner}).orderBy('clientCreatedAt','desc').limit(8).get()
    return (res.data||[]).map(orderView).filter(Boolean)
  }catch(e){return []}
}

exports.main=async(event)=>{
  const wxContext=cloud.getWXContext()||{},owner=wxContext.OPENID
  if(!owner&&event&&event.Type==='Timer'&&event.TriggerName==='payment-reconcile-every-5-min')return {success:true,result:await paymentQuery().due()}
  if(!owner)throw new Error('OPENID_REQUIRED')
  const action=clean(event&&event.action,40)||'status'
  if(action==='status'){
    const usage=shapeUsage(await rawUsage(owner)),config=paymentConfig()
    return {success:true,result:{usage,virtualPaymentConfigured:config.enabled,products:publicProducts(config.products),paymentEnv:config.env,recentOrders:await recentOrders(owner)}}
  }
  if(action==='createOrder'){
    try{return {success:true,result:await createOrder(owner,event,wxContext)}}
    catch(error){
      const known=new Set([...Object.values(SESSION_ERRORS),'PAYMENT_LOGIN_CODE_REQUIRED','PAYMENT_APP_ID_REQUIRED','PAYMENT_APP_ID_MISMATCH','PAYMENT_APP_SECRET_REQUIRED','PAYMENT_SESSION_NETWORK_ERROR','PAYMENT_SESSION_EXCHANGE_FAILED','PAYMENT_SESSION_RESPONSE_INVALID','PAYMENT_IDENTITY_MISMATCH','PAYMENT_NOT_CONFIGURED','PAYMENT_PRODUCT_INVALID'])
      const code=known.has(error&&error.message)?error.message:'PAYMENT_ORDER_FAILED'
      console.warn('[aiAccount] create order rejected',{errorCode:code})
      return {success:false,error:code}
    }
  }
  if(action==='orderStatus')return {success:true,result:await getOrderStatus(owner,event)}
  if(action==='listOrders')return {success:true,result:await listOrders(owner,event)}
  throw new Error('UNKNOWN_ACTION')
}
