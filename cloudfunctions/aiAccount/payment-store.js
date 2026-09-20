'use strict'
const crypto=require('crypto')
function createPaymentStore(db){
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
  if(!fields.wxOrderId&&!fields.transactionId)throw new Error('PAYMENT_PLATFORM_ORDER_REQUIRED')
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
    const bindingId=fields.wxOrderId?shortHash(`wx|${fields.wxOrderId}`):null
    const binding=bindingId?firstDoc(await tx.collection(LEDGER).doc(bindingId).get()):null
    if(binding&&(binding.outTradeNo!==fields.outTradeNo||binding.ownerOpenId!==order.ownerOpenId))throw new Error('PAYMENT_PLATFORM_ORDER_CONFLICT')
    if(order.wxOrderId&&fields.wxOrderId&&order.wxOrderId!==fields.wxOrderId)throw new Error('PAYMENT_PLATFORM_ORDER_CONFLICT')
    // Refund review changes order.status; the committed grant must remain final.
    const paidLedger=firstDoc(await tx.collection(LEDGER).doc(ledgerId).get())
    if(order.status==='fulfilled'||order.fulfilledAt||paidLedger){
      if((bindingId&&!binding)||(fields.source==='query'&&!order.deliveryAckPending)){
        if(bindingId&&!binding)await tx.collection(LEDGER).doc(bindingId).set({type:'payment_platform_binding',wxOrderId:fields.wxOrderId,outTradeNo:fields.outTradeNo,ownerOpenId:order.ownerOpenId,createdAt:db.serverDate()})
        await tx.collection(ORDERS).doc(orderId).update(Object.assign({},fields.wxOrderId?{wxOrderId:fields.wxOrderId}:{},fields.source==='query'?{deliveryAckPending:true}:{}))
        await tx.commit()
      }else await tx.rollback().catch(()=>{})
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
    if(bindingId)await tx.collection(LEDGER).doc(bindingId).set({type:'payment_platform_binding',wxOrderId:fields.wxOrderId,outTradeNo:fields.outTradeNo,ownerOpenId:owner,createdAt:db.serverDate()})
    await tx.collection(USAGE).doc(usageId).set(next)
    await tx.collection(ORDERS).doc(orderId).update({status:'fulfilled',paidAt:fields.paidTime?fields.paidTime*1000:now(),fulfilledAt:now(),transactionId:fields.transactionId,wxOrderId:fields.wxOrderId||'',deliveryAckPending:fields.source==='query',callbackRetryTimes:fields.retryTimes,updatedAt:db.serverDate()})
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

return {fulfill,recordRefund,orderDocId,firstDoc}
}
module.exports={createPaymentStore}
