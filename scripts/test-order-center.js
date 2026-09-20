const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto')
const root=path.resolve(__dirname,'..'),plain=x=>JSON.parse(JSON.stringify(x))
async function test(){
  let owner='owner-a',fail=false,reads=0
  const id=n=>crypto.createHash('sha256').update(`pay|${n}`).digest('hex').slice(0,32)
  const rows=Array.from({length:26},(_,i)=>({_id:id('order-'+i),outTradeNo:'order-'+i,ownerOpenId:'owner-a',clientCreatedAt:1700000000000+Math.floor(i/3),label:'Synthetic item',productId:'AI_200',priceCents:390,status:i%2?'pending':'fulfilled',grant:{aiPaidCredits:200},offerId:'private-offer',signData:'private-signature',sessionKey:'private-session',wxOrderId:'private-platform-id'}))
  rows.push({...rows[0],_id:id('other'),outTradeNo:'other',ownerOpenId:'owner-b',clientCreatedAt:1800000000000})
  const matches=(row,q)=>q.$and?q.$and.every(x=>matches(row,x)):q.$or?q.$or.some(x=>matches(row,x)):Object.entries(q).every(([k,v])=>v&&typeof v==='object'&&Object.hasOwn(v,'$lt')?row[k]<v.$lt:row[k]===v)
  const db={command:{and:x=>({$and:x}),or:x=>({$or:x}),lt:x=>({$lt:x})},collection(name){
    assert.equal(name,'cell_diary_virtual_pay_orders')
    return {where(filter){let count=0;const sorts=[];return {orderBy(k,d){sorts.push([k,d]);return this},limit(n){count=n;assert.equal(n,11);return this},async get(){reads++;if(fail)throw Error('DB_UNAVAILABLE');return {data:rows.filter(x=>matches(x,filter)).sort((a,b)=>{for(const [k,d] of sorts){if(a[k]!==b[k])return (a[k]<b[k]?-1:1)*(d==='desc'?-1:1)}return 0}).slice(0,count)}}}},doc(key){return {async get(){return {data:rows.find(x=>x._id===key)||null}}}}}
  }}
  const scope={exports:{},process:{env:{}},Buffer,console,require(name){
    if(name==='wx-server-sdk')return {init(){},database:()=>db,getWXContext:()=>({OPENID:owner})}
    if(name==='node-fetch')return ()=>{throw Error('LIST_MUST_NOT_CALL_PAYMENT_API')}
    if(name==='./virtual-pay-core')return require('../cloudfunctions/aiAccount/virtual-pay-core')
    return require(name)
  }}
  vm.runInNewContext(fs.readFileSync(path.join(root,'cloudfunctions/aiAccount/index.js'),'utf8'),scope)
  const main=scope.exports.main,first=(await main({action:'listOrders',ownerOpenId:'owner-b',limit:999})).result
  assert.equal(first.items.length,10);assert.ok(first.nextCursor)
  assert.ok(first.items.every(x=>x.outTradeNo!=='other'))
  const serialized=JSON.stringify(first);for(const marker of ['private-','ownerOpenId','signData','sessionKey'])assert.ok(!serialized.includes(marker))
  // Adding a new top order while paginating cannot shift, repeat or skip the old rows.
  rows.push({...rows[0],_id:id('new'),outTradeNo:'new',clientCreatedAt:1900000000000})
  const second=(await main({action:'listOrders',cursor:first.nextCursor})).result
  const third=(await main({action:'listOrders',cursor:second.nextCursor})).result
  assert.equal(second.items.length,10);assert.equal(third.items.length,6);assert.equal(third.nextCursor,'')
  assert.equal(new Set([...first.items,...second.items,...third.items].map(x=>x.outTradeNo)).size,26)
  await assert.rejects(main({action:'listOrders',cursor:'not-a-cursor'}),/PAYMENT_CURSOR_INVALID/)
  await assert.rejects(main({action:'listOrders',cursor:Buffer.from(JSON.stringify({at:1,id:{$ne:'x'}})).toString('base64url')}),/PAYMENT_CURSOR_INVALID/)
  await assert.rejects(main({action:'orderStatus',outTradeNo:'other'}),/PAYMENT_ORDER_NOT_FOUND/)
  owner='owner-b';const other=(await main({action:'listOrders',cursor:first.nextCursor})).result;assert.equal(other.items.length,0)
  owner='empty-owner';assert.equal((await main({action:'listOrders'})).result.items.length,0)
  fail=true;await assert.rejects(main({action:'listOrders'}),/DB_UNAVAILABLE/);fail=false
  const count=reads;owner='';await assert.rejects(main({action:'listOrders'}),/OPENID_REQUIRED/);assert.equal(reads,count)

  let page,resolver,provider,clipboard='',toasts=[]
  const wx={cloud:{callFunction:args=>provider(args)},setClipboardData:({data})=>{clipboard=data},showToast:x=>toasts.push(x),showModal(){}}
  const success=result=>({result:{success:true,result}})
  vm.runInNewContext(fs.readFileSync(path.join(root,'miniprogram/pages/quota/quota.js'),'utf8'),{Page:p=>page=p,wx,console,setTimeout,require:name=>require(path.join(root,'miniprogram/pages/quota',name))})
  page.setData=patch=>Object.assign(page.data,patch);page.refresh=async()=>{}
  provider=async()=>success(first);await page.reloadOrders()
  assert.equal(page.data.orders.length,10);assert.equal(page.data.orders[0].amountText,'¥3.90');assert.equal(page.data.orders[0].benefitText,'200 AI credits')
  const event={currentTarget:{dataset:{order:first.items[0].outTradeNo}}}
  page.toggleOrder(event);assert.equal(page.data.expandedOrder,event.currentTarget.dataset.order)
  page.copyOrder(event);assert.equal(clipboard,event.currentTarget.dataset.order)
  page.copyOrder({currentTarget:{dataset:{order:'someone-else'}}});assert.equal(clipboard,event.currentTarget.dataset.order)
  provider=async()=>success({items:[first.items[0],...second.items],nextCursor:second.nextCursor});await page.loadMoreOrders();assert.equal(page.data.orders.length,20)
  provider=async()=>{throw Error('NETWORK')};await page.reloadOrders();assert.equal(page.data.orders.length,20);assert.ok(page.data.ordersError);assert.equal(page.data.ordersLoading,false)
  provider=()=>new Promise(resolve=>resolver=resolve);const stale=page.reloadOrders()
  provider=async()=>success({items:[],nextCursor:''});await page.reloadOrders();resolver(success(first));await stale;assert.equal(page.data.orders.length,0)
  provider=async()=>success(first);await page.reloadOrders()
  provider=async()=>success({...first.items[0],status:'fulfilled',paidAt:1700000000000,fulfilledAt:1700000001000})
  await page.refreshOrder(event);assert.equal(page.data.orders[0].statusText,'已到账');assert.equal(page.data.refreshingOrder,'')
  provider=async()=>{throw Error('NETWORK')};await page.refreshOrder(event);assert.equal(toasts.at(-1).title,'状态未能更新，请稍后重试');assert.equal(page.data.orders[0].statusText,'已到账')
  const {displayOrder}=require('../miniprogram/utils/order-display')
  assert.equal(displayOrder({status:'refund_pending_review',grant:{aiPaidCredits:500,spaceBytes:1073741824,spaceDays:365}}).benefitText,'500 AI credits + 1 GB 云空间 / 365天')
  assert.equal(displayOrder({status:'future-state'}).statusText,'状态待核实')
  assert.equal(displayOrder({status:'pending'}).paidText,'暂无记录')
  console.log('Order center PASS: owner isolation, safe fields, stable multi-page history, invalid cursors, read errors, details/copy/refresh, stale-response guard, historical grants')
}
test().catch(error=>{console.error(error);process.exitCode=1})
