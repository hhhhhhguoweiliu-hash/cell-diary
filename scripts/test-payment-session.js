'use strict'
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm')
const {verifyAppCredentials}=require('./virtual-pay-config')
const root=path.resolve(__dirname,'..')
async function test(){
 const logs=[],requests=[],writes=[]
 const secret='synthetic-app-secret',code='synthetic-login-code',session='synthetic-session-key',owner='synthetic-owner',appid='synthetic-app-id'
 let response={session_key:session,openid:owner},networkFailure=false
 const db={serverDate:()=>1,collection:()=>({doc:()=>({get:async()=>({data:null}),set:async value=>{writes.push(value)}})})}
 const env={WECHAT_MINIPROGRAM_APP_SECRET:secret,WECHAT_MINIPROGRAM_APP_ID:appid,VIRTUAL_PAY_ENABLED:'1',VIRTUAL_PAY_OFFER_ID:'test-offer',VIRTUAL_PAY_APP_KEY:'test-payment-key',VIRTUAL_PAY_PRODUCTS_B64:Buffer.from(JSON.stringify([{productId:'AI_200',label:'test',priceCents:390,grant:{aiPaidCredits:200}}])).toString('base64')}
 const scope={exports:{},process:{env},Buffer,console:{info:(...x)=>logs.push(x),warn:(...x)=>logs.push(x)},require:name=>{
  if(name==='wx-server-sdk')return {init:()=>{},database:()=>db,getWXContext:()=>({APPID:appid,OPENID:owner}),openapi:{auth:{code2Session:()=>{throw Error('must not call alternate provider')}}}}
  if(name==='node-fetch')return async(url,options)=>{requests.push({url,options});if(networkFailure)throw Error(url);return {ok:true,json:async()=>response}}
  if(name==='./virtual-pay-core')return require('../cloudfunctions/aiAccount/virtual-pay-core')
  return require(name)
 }}
 vm.runInNewContext(fs.readFileSync(path.join(root,'cloudfunctions/aiAccount/index.js'),'utf8'),scope)
 const resolve=vm.runInNewContext('resolveSessionKey',scope)
 assert.equal(await resolve(code,{APPID:appid},owner,appid),session)
 assert.equal(requests.length,1)
 assert.equal(new URL(requests[0].url).searchParams.get('js_code'),code)
 const successful=await scope.exports.main({action:'createOrder',loginCode:code,loginAppId:appid,productId:'AI_200'})
 assert.equal(successful.success,true);assert.equal(writes.length,1);assert.equal(writes[0].data.status,'pending')
 assert.ok(!JSON.stringify(successful).includes(session));assert.ok(!JSON.stringify(writes).includes(session))
 for(const [errcode,expected] of [[40125,'PAYMENT_APP_SECRET_INVALID'],[40029,'PAYMENT_LOGIN_CODE_INVALID'],[40163,'PAYMENT_LOGIN_CODE_USED'],[40013,'PAYMENT_APP_ID_INVALID']]){
  response={errcode,errmsg:secret+code+session};const before=requests.length
  const result=await scope.exports.main({action:'createOrder',loginCode:code,loginAppId:appid,productId:'AI_200'})
  assert.equal(result.success,false);assert.equal(result.error,expected);assert.equal(requests.length,before+1);assert.equal(writes.length,1)
 }
 let count=requests.length
 await assert.rejects(resolve('',{APPID:appid},owner),/LOGIN_CODE_REQUIRED/)
 await assert.rejects(resolve(code,{APPID:'wrong'},owner),/APP_ID_MISMATCH/)
 await assert.rejects(resolve(code,{APPID:appid},owner,'wrong'),/APP_ID_MISMATCH/)
 await assert.rejects(resolve(code,{},owner),/APP_ID_REQUIRED/)
 assert.equal(requests.length,count)
 response={session_key:session};await assert.rejects(resolve(code,{APPID:appid},owner),/RESPONSE_INVALID/)
 response={session_key:session,openid:'different-owner'};await assert.rejects(resolve(code,{APPID:appid},owner),/IDENTITY_MISMATCH/)
 networkFailure=true;await assert.rejects(resolve(code,{APPID:appid},owner),/NETWORK_ERROR/)
 const logText=JSON.stringify(logs);for(const value of [secret,code,session,owner,appid])assert.ok(!logText.includes(value))
 await assert.rejects(verifyAppCredentials(appid,secret,async()=>({ok:true,json:async()=>({errcode:40125})})),/APP_SECRET_INVALID/)
 await verifyAppCredentials(appid,secret,async(url,options)=>{assert.equal(JSON.parse(options.body).force_refresh,false);return {ok:true,json:async()=>({access_token:'synthetic-token'})}})

 let page,loginCalls=0,payCalls=0,createCalls=0,releaseLogin
 const frontLogs=[],sentCodes=[]
 const wx={getAccountInfoSync:()=>({miniProgram:{appId:appid}}),login:options=>{loginCalls++;releaseLogin=()=>options.success({code:'fresh-'+loginCalls})},cloud:{callFunction:async({data})=>{createCalls++;sentCodes.push(data.loginCode);assert.equal(data.loginAppId,appid);return {result:{success:true,result:{outTradeNo:'test-order',mode:'short_series_goods',paySig:'test',signData:'test',signature:'test'}}}}},requestVirtualPayment:options=>{payCalls++;options.success()},showLoading:()=>{},hideLoading:()=>{},showToast:()=>{},showModal:()=>{}}
 vm.runInNewContext(fs.readFileSync(path.join(root,'miniprogram/pages/quota/quota.js'),'utf8'),{require:name=>require(path.join(root,'miniprogram/pages/quota',name)),Page:p=>{page=p},wx,console:{warn:(...x)=>frontLogs.push(x)},setTimeout})
 page.setData=x=>Object.assign(page.data,x)
 const originalCall=wx.cloud.callFunction
 page.data.paymentConfigured=true;page.data.products=[{productId:'AI_200'}]
 wx.cloud.callFunction=async()=>{throw Error('synthetic network failure')}
 await page.refresh();assert.equal(page.data.paymentConfigured,false);assert.equal(page.data.products.length,0);assert.equal(page.data.loading,false)
 const originalPayment=wx.requestVirtualPayment
 wx.requestVirtualPayment=undefined;wx.canIUse=()=>true
 await page.refresh();assert.equal(page.data.paymentSupported,false)
 wx.requestVirtualPayment=originalPayment;wx.cloud.callFunction=originalCall
 page.data.paymentSupported=true;page.data.paymentConfigured=true;page.refresh=async()=>{};page.loadOrders=async()=>{};page.waitForFulfillment=async()=>({status:'fulfilled'})
 const event={currentTarget:{dataset:{product:'AI_200'}}}
 const first=page.buy(event);await page.buy(event);assert.equal(loginCalls,1);releaseLogin();await first
 const second=page.buy(event);releaseLogin();await second
 assert.deepEqual(sentCodes,['fresh-1','fresh-2']);assert.equal(payCalls,2);assert.equal(createCalls,2)
 wx.login=options=>options.success({code:''});await page.buy(event);assert.equal(createCalls,2);assert.equal(payCalls,2)
 wx.login=options=>options.success({code:'fresh-failure'});wx.cloud.callFunction=async()=>({result:{success:false,error:'PAYMENT_APP_SECRET_INVALID'}});await page.buy(event);assert.equal(payCalls,2)
 assert.ok(!JSON.stringify(frontLogs).includes('fresh-failure'))
 wx.login=options=>options.success({code:'fresh-refund'});wx.cloud.callFunction=originalCall
 const modals=[];wx.showModal=options=>modals.push(options)
 page.waitForFulfillment=async()=>({status:'refund_pending_review'})
 await page.buy(event);assert.equal(modals.at(-1).title,'退款处理中')
 const beforePay=payCalls
 wx.cloud.callFunction=async()=>({result:{success:true,result:{mode:'invalid-mode'}}})
 await page.buy(event);assert.equal(payCalls,beforePay)
 page.data.loading=true;const beforeLogin=loginCalls;await page.buy(event);assert.equal(loginCalls,beforeLogin)
 console.log('Session single exchange, credential errors, AppID/OpenID, safe logs, order writes and fresh wx.login/double-click guard: PASS')
}
test().catch(error=>{console.error(error);process.exitCode=1})
