const cloud=require('wx-server-sdk')
const crypto=require('crypto')
const fetch=require('node-fetch')

cloud.init({env:cloud.DYNAMIC_CURRENT_ENV})
const db=cloud.database()
const USAGE='cell_diary_storage_usage'
const DEFAULT_AI_CREDITS=30
const SPACE_GRACE_MS=45*24*60*60*1000

function hash(value){return crypto.createHash('sha256').update(String(value||'')).digest('hex').slice(0,32)}
function clean(value,max=200){return String(value==null?'':value).trim().slice(0,max)}
function now(){return Date.now()}
async function rawUsage(owner){let row=null;try{row=(await db.collection(USAGE).doc(hash(owner)).get()).data}catch(e){};return row||{}}
function wallet(row){
  const hasSplit=row&&((row.aiCreditsBonusBalance!=null)||(row.aiCreditsPaidBalance!=null))
  let bonus=Math.max(0,Number(hasSplit?row.aiCreditsBonusBalance:(row.aiCreditsBalance!=null?row.aiCreditsBalance:DEFAULT_AI_CREDITS)))
  const paid=Math.max(0,Number(row.aiCreditsPaidBalance||0)),bonusExpiresAt=Number(row.aiCreditsBonusExpiresAt||0)||null
  if(bonusExpiresAt&&bonusExpiresAt<=now())bonus=0
  return {bonus,paid,balance:bonus+paid,bonusExpiresAt}
}
function space(row){
  const quotaBytes=Math.max(0,Number(row.quotaBytes||0)),expiresAt=Number(row.planExpiresAt||0)||null
  if(!quotaBytes)return {state:'free',active:false,graceUntil:null}
  if(!expiresAt||expiresAt>now())return {state:'active',active:true,graceUntil:expiresAt?expiresAt+SPACE_GRACE_MS:null}
  const graceUntil=expiresAt+SPACE_GRACE_MS
  return {state:graceUntil>now()?'grace':'expired',active:false,graceUntil}
}
function shapeUsage(row){
  const usedBytes=Math.max(0,Number(row.usedBytes||0)),quotaBytes=Math.max(0,Number(row.quotaBytes||0)),planExpiresAt=Number(row.planExpiresAt||0)||null,w=wallet(row),s=space(row)
  return {
    usedBytes,quotaBytes,remainingBytes:Math.max(0,quotaBytes-usedBytes),plan:clean(row.plan,80)||'free-text',planActive:s.active,planExpiresAt,spaceState:s.state,spaceGraceUntil:s.graceUntil,
    aiCreditsBalance:w.balance,aiCreditsBonusBalance:w.bonus,aiCreditsPaidBalance:w.paid,aiCreditsBonusExpiresAt:w.bonusExpiresAt,
    aiCreditsLifetimeEarned:Math.max(0,Number(row.aiCreditsLifetimeEarned||0)),aiCreditsLifetimeSpent:Math.max(0,Number(row.aiCreditsLifetimeSpent||0))
  }
}
function paymentConfig(){
  let products=[]
  try{products=JSON.parse(process.env.VIRTUAL_PAY_PRODUCTS_JSON||'[]')}catch(e){}
  products=(Array.isArray(products)?products:[]).map(item=>({productId:clean(item&&item.productId,120),label:clean(item&&item.label,80),description:clean(item&&item.description,180),priceText:clean(item&&item.priceText,40),kind:clean(item&&item.kind,40),benefitText:clean(item&&item.benefitText,100)})).filter(item=>item.productId&&item.label)
  const endpoint=clean(process.env.VIRTUAL_PAY_ORDER_ENDPOINT,1000)
  const enabled=String(process.env.VIRTUAL_PAY_ENABLED||'')==='1'&&!!endpoint&&products.length>0
  return {enabled,products,endpoint}
}
async function createOrder(owner,event){
  const config=paymentConfig();if(!config.enabled)throw new Error('PAYMENT_NOT_CONFIGURED')
  const productId=clean(event&&event.productId,120),product=config.products.find(item=>item.productId===productId);if(!product)throw new Error('PAYMENT_PRODUCT_INVALID')
  const headers={'Content-Type':'application/json'}
  const token=clean(process.env.VIRTUAL_PAY_ORDER_TOKEN,1000);if(token)headers.Authorization=`Bearer ${token}`
  const response=await fetch(config.endpoint,{method:'POST',headers,body:JSON.stringify({productId,ownerOpenId:owner,source:'cell-diary-mini-program'})})
  if(!response.ok)throw new Error(`PAYMENT_ORDER_HTTP_${response.status}`)
  const body=await response.json(),orderid=clean(body&&body.orderid,200),mode=clean(body&&body.mode,80),paySig=clean(body&&body.paySig,3000),signature=clean(body&&body.signature,3000)
  const rawSignData=body&&body.signData
  const signData=typeof rawSignData==='string'?rawSignData:(rawSignData&&typeof rawSignData==='object'?JSON.stringify(rawSignData):'')
  if(!orderid||!mode||!paySig||!signature||!signData)throw new Error('PAYMENT_ORDER_INVALID')
  return {orderid,mode,paySig,signature,signData}
}

exports.main=async(event)=>{
  const owner=(cloud.getWXContext()||{}).OPENID;if(!owner)throw new Error('OPENID_REQUIRED')
  const action=clean(event&&event.action,40)||'status'
  if(action==='status'){
    const usage=shapeUsage(await rawUsage(owner)),config=paymentConfig()
    return {success:true,result:{usage,virtualPaymentConfigured:config.enabled,products:config.products}}
  }
  if(action==='createOrder')return {success:true,result:await createOrder(owner,event)}
  throw new Error('UNKNOWN_ACTION')
}
