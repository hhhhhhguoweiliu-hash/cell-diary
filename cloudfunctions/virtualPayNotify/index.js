const tcb=require('@cloudbase/node-sdk')
const crypto=require('crypto')
const {decode,ack}=require('./callback-codec')

const app=tcb.init({env:tcb.SYMBOL_CURRENT_ENV})
const db=app.database()

const {createPaymentStore}=require('./payment-store')
const {fulfill,recordRefund}=createPaymentStore(db)
function clean(value,max=500){return String(value==null?'':value).trim().slice(0,max)}
function integer(value,min=0,max=Number.MAX_SAFE_INTEGER){const n=Math.floor(Number(value||0));return Math.max(min,Math.min(max,Number.isFinite(n)?n:min))}
function shortHash(value){return crypto.createHash('sha256').update(String(value||'')).digest('hex').slice(0,32)}
function http(statusCode,body,contentType='application/json; charset=utf-8'){
  const text=typeof body==='string'?body:JSON.stringify(body)
  return {statusCode,headers:{'Content-Type':contentType,'Cache-Control':'no-store'},body:text}
}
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
    if(value&&typeof value==='object')return {body:value,format:'json'}
    if(typeof value==='string'){
      let text=value
      if(event&&event.isBase64Encoded){try{text=Buffer.from(text,'base64').toString('utf8')}catch(e){}}
      return decode(text)
    }
  }
  if(event&&typeof event==='object'&&(event.Event||event.event||event.OutTradeNo))return {body:event,format:'json'}
  return {body:{},format:'json'}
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
    wxOrderId:clean(pay.MchOrderNo||pay.mchOrderNo||body.wx_order_id,160),
    transactionId:clean(pay.TransactionId||pay.transactionId||body.TransactionId||body.transactionId,160),
    paidTime:integer(pay.PaidTime||pay.paidTime||body.PaidTime,0,9999999999),
    refundFee:integer(body.RefundFee||body.refundFee,0,100000000),
    retryTimes:integer(body.RetryTimes||body.retryTimes,0,1000),
  }
}

exports.main=async(event,context)=>{
  const token=clean(process.env.VIRTUAL_PAY_MESSAGE_TOKEN,500)
  if(!token)return http(503,{ErrCode:1,ErrMsg:'CALLBACK_NOT_CONFIGURED'})
  const query=queryMap(event,context),method=methodOf(event,context)
  let decoded
  // Gateway GET challenges may carry body: ''. Their signature and echo live in the query.
  try{decoded=method==='GET'?{body:{},format:'json'}:parseBody(event,context)}catch(_){return http(400,{ErrCode:1,ErrMsg:'CALLBACK_BODY_INVALID'})}
  const {body,format}=decoded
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
    const result=ack(0,'success',format)
    return http(200,result.body,result.contentType)
  }catch(err){
    const code=/^PAYMENT_[A-Z_]+$/.test(err&&err.message)?err.message:'PAYMENT_CALLBACK_FAILED'
    console.error('[virtualPayNotify] callback failed',code,fields.outTradeNo?shortHash(fields.outTradeNo):'no-order')
    const result=ack(1,code,format)
    return http(200,result.body,result.contentType)
  }
}
