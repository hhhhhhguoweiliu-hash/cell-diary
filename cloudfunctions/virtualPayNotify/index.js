const tcb=require('@cloudbase/node-sdk')
const crypto=require('crypto')

const app=tcb.init({env:tcb.SYMBOL_CURRENT_ENV})
const db=app.database()

const USAGE='cell_diary_storage_usage'
const ORDERS='cell_diary_virtual_pay_orders'
const LEDGER='cell_diary_payment_ledger'
const DEFAULT_AI_CREDITS=30
const DAY_MS=24*60*60*1000
let collectionsReady=false
let collectionsReadyPromise=null

function clean(value,max=500){return String(value==null?'':value).trim().slice(0,max)}
function integer(value,min=0,max=Number.MAX_SAFE_INTEGER){const n=Math.floor(Number(value||0));return Math.max(min,Math.min(max,Number.isFinite(n)?n:min))}
function hash(value){return crypto.createHash('sha256').update(String(value||'')).digest('hex')}
function shortHash(value){return hash(value).slice(0,32)}
function now(){return Date.now()}
function firstDoc(res){const data=res&&res.data;return Array.isArray(data)?(data[0]||null):(data||null)}
function isCollectionExistsError(err){const text=String(err&&((err.code||'')+' '+(err.message||err.errMsg||''))||'').toLowerCase();return text.includes('already exist')||text.includes('collection exist')||text.includes('resourceexist')||text.includes('table exist')||text.includes('409')}
async function ensureCollections(){
  if(collectionsReady)return
  if(collectionsReadyPromise)return collectionsReadyPromise
  collectionsReadyPromise=(async()=>{for(const name of [ORDERS,LEDGER]){try{await db.createCollection(name)}catch(err){if(!isCollectionExistsError(err))throw err}}collectionsReady=true})()
  try{await collectionsReadyPromise}finally{collectionsReadyPromise=null}
}
function usageDocId(owner){return shortHash(owner)}
function orderDocId(outTradeNo){return shortHash(`pay|${outTradeNo}`)}
function ledgerDocId(outTradeNo,event){return shortHash(`${outTradeNo}|${event}`)}
function http(statusCode,body,contentType='application/json; charset=utf-8'){
  const text=typeof body==='string'?body:JSON.stringify(body)
  return {statusCode,headers:{'Content-Type':contentType,'Cache-Control':'no-store'},body:text}
}
function ok(data={}){return http(200,Object.assign({ErrCode:0,ErrMsg:'success'},data))}
function queryMap(event,context){
  const out={}
  const candidates=[event&&event.queryStringParameters,event&&event.query,event&&event.request&&event.request.query,context&&context.httpContext&&context.httpContext.query]
  for(const raw of candidates){if(!raw)continue;if(typeof raw==='string'){try{for(const [k,v] of new URLSearchParams(raw).entries())out[k]=v}catch(e){}}else if(typeof raw==='object'){for(const [k,v] of Object.entries(raw))out[k]=Array.isArray(v)?v[0]:v}}
  return out
}
function methodOf(event,context){return clean(event&&event.httpMethod||event&&event.requestContext&&event.requestContext.http&&event.requestContext.http.method||context&&context.httpContext&&context.httpContext.method||'POST',16).toUpperCase()}
function parseBody(event,context){
  const candidates=[event&&event.body,event&&event.data,event&&event.requestBody,event&&event.request&&event.request.body,context&&context.httpContext&&context.httpContext.body]
  for(let value of candidates){
    if(value==null)continue
    if(Buffer.isBuffer(value))value=value.toString('utf8')
    if(value&&typeof value==='object')return value
    if(typeof value==='string'){
      let text=value
      if(event&&event.isBase64Encoded){try{text=Buffer.from(text,'base64').toString('utf8')}catch(e){}}
      try{return JSON.parse(text)}catch(e){}
    }
  }
  if(event&&typeof event==='object'&&(event.Event||event.event||event.OutTradeNo))return event
  return {}
}
function verifySignature(token,timestamp,nonce,signature){
  const expected=crypto.createHash('sha1').update([String(token||''),String(timestamp||''),String(nonce||'')].sort().join('')).digest('hex')
  const actual=String(signature||'')
  if(!actual||actual.length!==expected.length)return false
  try{return crypto.timingSafeEqual(Buffer.from(actual),Buffer.from(expected))}catch(e){return false}
}
function normalizePush(body){
  if(body&&typeof body.payload==='string'&&body.event){
    try{
      const payload=JSON.parse(body.payload)
      return Object.assign({},payload,{Event:body.event,OutTradeNo:payload.OutTradeNo||body.outTradeNo,TransactionId:payload.TransactionId||body.transactionId})
    }catch(e){}
  }
  return body||{}
}
function callbackFields(body){
  const goods=body.GoodsInfo||body.goodsInfo||{}
  const pay=body.WeChatPayInfo||body.PayInfo||body.payInfo||{}
  return {
    event:clean(body.Event||body.event,80),
    outTradeNo:clean(body.OutTradeNo||body.outTradeNo||body.MchOrderId||body.mchOrderId,80),
    openId:clean(body.OpenId||body.openid||body.openId,200),
    env:body.Env!=null?integer(body.Env,0,1):null,
    productId:clean(goods.ProductId||goods.productId||body.ProductId,80),
    actualPrice:integer(goods.ActualPrice!=null?goods.ActualPrice:body.ActualPrice,0,100000000),
    quantity:integer(goods.Quantity||body.Quantity||1,1,100000),
    transactionId:clean(pay.TransactionId||pay.transactionId||body.TransactionId||body.transactionId,160),
    paidTime:integer(pay.PaidTime||pay.paidTime||body.PaidTime,0,9999999999),
    refundFee:integer(body.RefundFee||body.refundFee,0,100000000),
    retryTimes:integer(body.RetryTimes||body.retryTimes,0,1000),
  }
}
function wallet(row){
  row=row||{}
  const split=(row.aiCreditsBonusBalance!=null)||(row.aiCreditsPaidBalance!=null)
  const bonus=Math.max(0,Number(split?row.aiCreditsBonusBalance:(row.aiCreditsBalance!=null?row.aiCreditsBalance:DEFAULT_AI_CREDITS)))
  const paid=Math.max(0,Number(row.aiCreditsPaidBalance||0))
  return {bonus,paid,balance:bonus+paid}
}
function cleanUsageForWrite(row,owner){
  const base=Object.assign({ownerOpenId:owner,usedBytes:Number(row&&row.usedBytes||0),quotaBytes:Number(row&&row.quotaBytes||0),plan:row&&row.plan||'free-text',createdAt:row&&row.createdAt||db.serverDate()},row||{})
  delete base._id;delete base._openid
  return base
}
function validatePaidOrder(order,fields){
  if(!order)throw new Error('PAYMENT_ORDER_NOT_FOUND')
  if(fields.openId&&fields.openId!==order.ownerOpenId)throw new Error('PAYMENT_OPENID_MISMATCH')
  if(fields.productId&&fields.productId!==order.productId)throw new Error('PAYMENT_PRODUCT_MISMATCH')
  if(fields.env!=null&&Number(order.env)!==fields.env)throw new Error('PAYMENT_ENV_MISMATCH')
  if(fields.actualPrice&&Number(order.priceCents)!==fields.actualPrice)throw new Error('PAYMENT_AMOUNT_MISMATCH')
  if(fields.quantity!==1)throw new Error('PAYMENT_QUANTITY_MISMATCH')
}
async function fulfill(fields){
  await ensureCollections()
  if(!fields.outTradeNo)throw new Error('PAYMENT_ORDER_REQUIRED')
  const tx=await db.startTransaction(),orderId=orderDocId(fields.outTradeNo),ledgerId=ledgerDocId(fields.outTradeNo,'paid')
  try{
    const order=firstDoc(await tx.collection(ORDERS).doc(orderId).get())
    validatePaidOrder(order,fields)
    // Refund review changes order.status; the committed grant must remain final.
    const paidLedger=firstDoc(await tx.collection(LEDGER).doc(ledgerId).get())
    if(order.status==='fulfilled'||order.fulfilledAt||paidLedger){
      await tx.rollback().catch(()=>{})
      return {idempotent:true,outTradeNo:fields.outTradeNo}
    }
    if(order.status==='refunded')throw new Error('PAYMENT_ORDER_ALREADY_REFUNDED')
    if(order.status==='refund_pending_review'||order.refundStatus==='recorded')throw new Error('PAYMENT_REFUND_REVIEW_REQUIRED')
    if(order.status!=='pending')throw new Error('PAYMENT_ORDER_NOT_PENDING')
    const owner=order.ownerOpenId,usageId=usageDocId(owner),usageRow=firstDoc(await tx.collection(USAGE).doc(usageId).get())||{},w=wallet(usageRow),grant=order.grant||{}
    const aiPaidCredits=integer(grant.aiPaidCredits,0,100000000),spaceBytes=integer(grant.spaceBytes,0,1024*1024*1024*1024),spaceDays=integer(grant.spaceDays,0,3650),spacePlan=clean(grant.spacePlan||order.productId,80)
    const refundDebt=Math.max(0,Number(usageRow.aiCreditsPaidRefundDebt||0)),creditAgainstDebt=Math.min(refundDebt,aiPaidCredits),creditedAi=aiPaidCredits-creditAgainstDebt
    const nextPaid=w.paid+creditedAi,next=Object.assign(cleanUsageForWrite(usageRow,owner),{
      aiCreditsBonusBalance:w.bonus,
      aiCreditsPaidBalance:nextPaid,
      aiCreditsBalance:w.bonus+nextPaid,
      aiCreditsPaidRefundDebt:refundDebt-creditAgainstDebt,
      aiCreditsLifetimeEarned:Math.max(0,Number(usageRow.aiCreditsLifetimeEarned||0))+creditedAi,
      aiCreditsLifetimePurchased:Math.max(0,Number(usageRow.aiCreditsLifetimePurchased||0))+aiPaidCredits,
      updatedAt:db.serverDate(),
    })
    if(spaceBytes>0){
      const currentQuota=Math.max(0,Number(usageRow.quotaBytes||0)),currentExpiry=Number(usageRow.planExpiresAt||0)||0,baseExpiry=currentExpiry>now()?currentExpiry:now()
      next.quotaBytes=Math.max(currentQuota,spaceBytes)
      if(spaceDays>0)next.planExpiresAt=baseExpiry+spaceDays*DAY_MS
      next.plan=spacePlan||order.productId
      next.spacePurchaseRefundHoldAt=0
    }
    await tx.collection(USAGE).doc(usageId).set(next)
    await tx.collection(ORDERS).doc(orderId).update({status:'fulfilled',paidAt:fields.paidTime?fields.paidTime*1000:now(),fulfilledAt:now(),transactionId:fields.transactionId,callbackRetryTimes:fields.retryTimes,updatedAt:db.serverDate()})
    await tx.collection(LEDGER).doc(ledgerId).set({ownerOpenId:owner,outTradeNo:fields.outTradeNo,productId:order.productId,type:'payment_fulfilled',priceCents:Number(order.priceCents||0),aiPaidCreditsGranted:creditedAi,aiPaidCreditsPurchased:aiPaidCredits,aiCreditsDebtOffset:creditAgainstDebt,spaceBytesGranted:spaceBytes,spaceDaysGranted:spaceDays,transactionId:fields.transactionId,createdAt:db.serverDate()})
    await tx.commit()
    return {idempotent:false,outTradeNo:fields.outTradeNo}
  }catch(err){await tx.rollback().catch(()=>{});throw err}
}
async function recordRefund(fields,body){
  await ensureCollections()
  if(!fields.outTradeNo)return {ignored:true}
  const tx=await db.startTransaction(),orderId=orderDocId(fields.outTradeNo),ledgerId=ledgerDocId(fields.outTradeNo,'refund')
  try{
    const order=firstDoc(await tx.collection(ORDERS).doc(orderId).get())
    if(!order){await tx.rollback().catch(()=>{});return {ignored:true}}
    if(order.refundStatus==='recorded'){await tx.rollback().catch(()=>{});return {idempotent:true}}
    await tx.collection(ORDERS).doc(orderId).update({status:'refund_pending_review',refundStatus:'recorded',refundFee:fields.refundFee,refundRecordedAt:now(),refundRequiresReview:true,updatedAt:db.serverDate()})
    await tx.collection(LEDGER).doc(ledgerId).set({ownerOpenId:order.ownerOpenId,outTradeNo:fields.outTradeNo,productId:order.productId,type:'refund_recorded',refundFee:fields.refundFee,automaticEntitlementDeletion:false,requiresReview:true,createdAt:db.serverDate()})
    await tx.commit()
    return {recorded:true}
  }catch(err){await tx.rollback().catch(()=>{});throw err}
}

exports.main=async(event,context)=>{
  const token=clean(process.env.VIRTUAL_PAY_MESSAGE_TOKEN,500)
  if(!token)return http(503,{ErrCode:1,ErrMsg:'CALLBACK_NOT_CONFIGURED'})
  const query=queryMap(event,context),method=methodOf(event,context),body=parseBody(event,context)
  const timestamp=clean(query.timestamp||body.timestamp,40),nonce=clean(query.nonce||body.nonce,120),signature=clean(query.signature||body.signature,120)
  if(!verifySignature(token,timestamp,nonce,signature))return http(401,{ErrCode:1,ErrMsg:'INVALID_SIGNATURE'})
  if(method==='GET'){
    const echo=clean(query.echostr||body.echostr,4000)
    return http(200,echo,'text/plain; charset=utf-8')
  }
  const normalized=normalizePush(body),fields=callbackFields(normalized)
  try{
    if(fields.event==='xpay_goods_deliver_notify')await fulfill(fields)
    else if(fields.event==='xpay_refund_notify')await recordRefund(fields,normalized)
    else console.warn('[virtualPayNotify] ignored event',fields.event||'unknown')
    return ok()
  }catch(err){
    const code=clean(err&&err.message||'PAYMENT_CALLBACK_FAILED',160)
    console.error('[virtualPayNotify] callback failed',code,fields.outTradeNo?shortHash(fields.outTradeNo):'no-order')
    return http(200,{ErrCode:1,ErrMsg:code})
  }
}
