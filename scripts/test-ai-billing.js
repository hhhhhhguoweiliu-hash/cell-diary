const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto'),{EventEmitter}=require('node:events')
const {createBilling}=require('../shared/ai-billing')
const root=path.resolve(__dirname,'..'),owner='synthetic-owner',hash=s=>crypto.createHash('sha256').update(s).digest('hex'),usageKey='cell_diary_storage_usage/'+hash(owner).slice(0,32)
function database(bonus,paid,extra={}){
  let data=new Map([[usageKey,{ownerOpenId:owner,aiCreditsBonusBalance:bonus,aiCreditsPaidBalance:paid,aiCreditsBalance:bonus+paid,...extra}]]),version=0
  const collection=(store,name)=>({doc:id=>({get:async()=>({data:store.has(name+'/'+id)?[structuredClone(store.get(name+'/'+id))]:[]}),set:async value=>{store.set(name+'/'+id,structuredClone(value))},update:async patch=>{store.set(name+'/'+id,{...store.get(name+'/'+id),...patch})}})})
  return {serverDate:()=>1234,collection:name=>collection(data,name),startTransaction:async()=>{
    const base=version,copy=structuredClone(data)
    return {collection:name=>collection(copy,name),commit:async()=>{if(base!==version)throw new Error('WriteConflict');data=copy;version++},rollback:async()=>{}}
  },wallet:()=>data.get(usageKey),rows:name=>[...data.entries()].filter(([key])=>key.startsWith(name+'/')).map(([,value])=>value)}
}
async function handler(db,options={}){
  let calls=0,downloads=0,deletes=0
  const fakeHttps={request:(url,settings,callback)=>{
    if(typeof settings==='function')callback=settings;
    const req=new EventEmitter();req.write=()=>{};req.end=()=>{calls++;queueMicrotask(()=>{
      if(options.fail){req.emit('error',new Error('secret upstream response'));return}
      const response=new EventEmitter();response.statusCode=200;callback(response)
      response.emit('data',Buffer.from(JSON.stringify({choices:[{message:{content:'【整理后的记录】测试'}}],usage:{prompt_tokens:100,completion_tokens:100}})));response.emit('end')
    })};return req
  }}
  const app={database:()=>db,downloadFile:async()=>{downloads++;return {fileContent:Buffer.from('test')}},deleteFile:async()=>{deletes++}}
  const context={require:name=>name==='https'?fakeHttps:name==='@cloudbase/node-sdk'?{init:()=>app}:name==='wx-server-sdk'?{init:()=>{},getWXContext:()=>({OPENID:options.noOwner?'':owner})}:name==='./ai-billing'?require('../shared/ai-billing'):require(name),exports:{},process:{env:{VISION_API_KEY:'synthetic-test-key'}},Buffer,URL,console:{warn:()=>{},error:()=>{}},setTimeout,clearTimeout}
  vm.runInNewContext(fs.readFileSync(path.join(root,'cloudfunctions/analyzeMicroscope/index.js'),'utf8'),context)
  return {call:context.exports.main,counts:()=>({calls,downloads,deletes})}
}
async function main(){
  for(const name of ['webDiary','analyzeMicroscope'])assert.equal(fs.readFileSync(path.join(root,'shared/ai-billing.js'),'utf8'),fs.readFileSync(path.join(root,'cloudfunctions',name,'ai-billing.js'),'utf8'),'bundled billing must match canonical source')
  let db=database(0,0),billing=createBilling(db)
  await assert.rejects(billing.reserve(owner,1),/AI_CREDIT_EXHAUSTED/);assert.equal(db.rows('cell_diary_ai_charges').length,0)
  db=database(3,7);billing=createBilling(db)
  let reservation=await billing.reserve(owner,6)
  assert.equal(db.wallet().aiCreditsBonusBalance,0);assert.equal(db.wallet().aiCreditsPaidBalance,4)
  await assert.rejects(billing.settle(owner,reservation.chargeId,'forged',2),/AUTH_REQUIRED/)
  await assert.rejects(billing.refund('other-owner',reservation.chargeId,reservation.settlementToken),/NOT_FOUND/)
  const settled=await billing.settle(owner,reservation.chargeId,reservation.settlementToken,2)
  assert.equal(settled.balance,8);assert.equal(db.wallet().aiCreditsBonusBalance,1);assert.equal(db.wallet().aiCreditsPaidBalance,7)
  await billing.settle(owner,reservation.chargeId,reservation.settlementToken,2)
  assert.equal(db.wallet().aiCreditsLifetimeSpent,2);assert.equal(db.rows('cell_diary_ai_ledger').length,2)
  await assert.rejects(billing.refund(owner,reservation.chargeId,reservation.settlementToken),/ALREADY_FINAL/)
  reservation=await billing.reserve(owner,8);await billing.settle(owner,reservation.chargeId,reservation.settlementToken,8)
  await assert.rejects(billing.reserve(owner,1),/AI_CREDIT_EXHAUSTED/)
  db=database(0,5);billing=createBilling(db)
  const concurrent=await Promise.allSettled([billing.reserve(owner,5),billing.reserve(owner,5)])
  assert.equal(concurrent.filter(r=>r.status==='fulfilled').length,1);assert.equal(db.wallet().aiCreditsBalance,0)
  reservation=concurrent.find(r=>r.status==='fulfilled').value
  await Promise.all([billing.refund(owner,reservation.chargeId,reservation.settlementToken),billing.refund(owner,reservation.chargeId,reservation.settlementToken)])
  assert.equal(db.wallet().aiCreditsBalance,5);assert.equal(db.rows('cell_diary_ai_ledger').length,2)
  let now=100;db=database(3,5,{aiCreditsBonusExpiresAt:200});billing=createBilling(db,()=>now)
  reservation=await billing.reserve(owner,5);now=201;await billing.refund(owner,reservation.chargeId,reservation.settlementToken)
  assert.equal(db.wallet().aiCreditsBalance,5,'expired bonus must not revive')
  db=database(NaN,1);await assert.rejects(createBilling(db).reserve(owner,1),/WALLET_INVALID/)
  db=database(0,0);let h=await handler(db);let result=await h.call({action:'text',text:'测试'})
  assert.equal(result.error,'AI_CREDIT_EXHAUSTED');assert.equal(h.counts().calls,0)
  const fileID='cloud://synthetic.env/ai-inputs/'+hash(owner).slice(0,32)+'/123_abc.jpg'
  result=await h.call({fileID});assert.equal(result.error,'AI_CREDIT_EXHAUSTED');assert.equal(h.counts().downloads,0);assert.equal(h.counts().calls,0)
  h=await handler(database(30,0),{noOwner:true});result=await h.call({action:'text',text:'测试',OPENID:owner});assert.equal(result.error,'OPENID_REQUIRED');assert.equal(h.counts().calls,0)
  h=await handler(database(30,0));result=await h.call({fileID:'cloud://synthetic.env/other/image.jpg'});assert.equal(result.error,'IMAGE_ACCESS_DENIED');assert.equal(h.counts().deletes,0)
  db=database(30,0);h=await handler(db,{fail:true});result=await h.call({action:'text',text:'测试'});assert.equal(result.error,'AI_UPSTREAM_FAILED');assert.equal(db.wallet().aiCreditsBalance,30);assert.equal(db.rows('cell_diary_ai_charges')[0].status,'refunded')
  db=database(30,0);h=await handler(db);result=await h.call({action:'text',text:'测试'});assert.equal(result.success,true);assert.equal(result.creditCost,1);assert.equal(db.wallet().aiCreditsBalance,29);assert.equal(h.counts().calls,1)
  result=await h.call({fileID});assert.equal(result.success,true);assert.equal(db.wallet().aiCreditsBalance,28);assert.equal(h.counts().downloads,1);assert.equal(h.counts().deletes,1)
  const mini=require('../miniprogram/utils/ai')
  const previousWx=global.wx
  try{
    let clientCalls=0
    global.wx={cloud:{callFunction:async args=>{clientCalls++;assert.equal(args.name,'analyzeMicroscope');assert.equal(args.data.action,'text');return {result:{success:false,error:'AI_CREDIT_EXHAUSTED'}}}}}
    await assert.rejects(mini.generateRecordOnline('synthetic record'),/AI_CREDIT_EXHAUSTED/);assert.equal(clientCalls,1)
    global.wx.cloud.callFunction=async()=>({result:{success:true,text:'synthetic answer',creditCost:1,creditBalance:9}})
    const miniAnswer=await mini.generateRecordOnline('synthetic record');assert.equal(miniAnswer.creditCost,1);assert.equal(miniAnswer.creditBalance,9)
  }finally{global.wx=previousWx}
  assert(!fs.readFileSync(path.join(root,'miniprogram/utils/ai.js'),'utf8').includes('extend.AI'),'no direct client AI bypass')
  console.log('AI billing PASS: exhaustion, bonus-first, exactly-once settlement/refund, concurrent last credit, ownership, expiry, model gate, failure refund, text/image success')
}
main().catch(error=>{console.error(error);process.exitCode=1})
