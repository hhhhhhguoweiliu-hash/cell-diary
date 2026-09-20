'use strict'
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const crypto = require('node:crypto')
const { parseCliJson, environment, mergeEnvironment, validateProducts, challenge, checkoutPatch } = require('./virtual-pay-config')
async function test() {
  assert.deepEqual(parseCliJson('CloudBase CLI 3.8.1\n{"data":{"FunctionName":"fn"}}'), { FunctionName: 'fn' })
  assert.throws(() => parseCliJson('invalid secret-value'), /CLI_JSON_UNAVAILABLE/)
  assert.throws(() => environment({ FunctionName: 'fn' }, 'fn'), /SHAPE_INVALID/)
  let remote = { KEEP_SECRET: 'not-a-real-secret', VIRTUAL_PAY_MESSAGE_TOKEN: 'old' }
  await mergeEnvironment('fn', { VIRTUAL_PAY_MESSAGE_TOKEN: 'new' }, {
    read: async () => remote, write: async (_, env) => { remote = env },
  })
  assert.equal(remote.KEEP_SECRET, 'not-a-real-secret')
  assert.equal(remote.VIRTUAL_PAY_MESSAGE_TOKEN, 'new')
  let writes = 0
  await assert.rejects(mergeEnvironment('fn', { TOKEN: 'new' }, {
    read: async () => { throw new Error('read unavailable') }, write: async () => { writes++ },
  }), /read unavailable/)
  assert.equal(writes, 0)
  const products = [
    { productId: 'AI_200', label: 'AI', priceCents: 390, grant: { aiPaidCredits: 200 } },
    { productId: 'space_1gb_year', label: 'Space', priceCents: 990, grant: { spaceBytes: 1073741824, spaceDays: 365 } },
    { productId: 'starter_bundle', label: 'Bundle', priceCents: 1490, grant: { aiPaidCredits: 500, spaceBytes: 1073741824, spaceDays: 365 } },
  ]
  assert.equal(validateProducts(JSON.stringify(products)).length, 3)
  assert.throws(() => validateProducts(JSON.stringify(products).replace('AI_200', 'ai_200')), /INVALID/)
  assert.throws(() => validateProducts(JSON.stringify(products).replace('500', '200')), /GRANT_INVALID/)
  assert.throws(() => validateProducts(JSON.stringify([products[0], products[0], products[2]])), /SET_INVALID/)
  products[2].label = '显微日记组合包：500 AI + 1GB/年'
  const patch = checkoutPatch({ CD_VPAY_OFFER_ID: 'test-offer', CD_VPAY_APP_KEY: 'test-only-key', CD_VPAY_PRODUCTS_JSON: JSON.stringify(products) })
  assert.equal(Object.hasOwn(patch, 'VIRTUAL_PAY_PRODUCTS_JSON'), false)
  assert.deepEqual(JSON.parse(Buffer.from(patch.VIRTUAL_PAY_PRODUCTS_B64, 'base64').toString('utf8')), products)
  remote = { KEEP_SECRET: 'test-only', VIRTUAL_PAY_PRODUCTS_JSON: 'legacy-json' }
  await mergeEnvironment('fn', patch, {
    read: async () => remote, write: async (_, env) => { remote = env },
  }, ['VIRTUAL_PAY_PRODUCTS_JSON'])
  assert.equal(Object.hasOwn(remote, 'VIRTUAL_PAY_PRODUCTS_JSON'), false)
  assert.equal(remote.KEEP_SECRET, 'test-only')
  assert.throws(() => checkoutPatch({ CD_VPAY_OFFER_ID: 'test', CD_VPAY_APP_KEY: 'test', CD_VPAY_PRODUCTS_JSON: 'invalid' }), /PRODUCTS_JSON_INVALID/)

  const accountScope = { exports: {}, process: { env: { ...patch, VIRTUAL_PAY_PRODUCTS_JSON: 'invalid legacy' } }, Buffer,
    require: name => name === 'wx-server-sdk' ? { init: () => {}, database: () => ({}) }
      : name === 'node-fetch' ? () => {} : name === './virtual-pay-core' ? require('../cloudfunctions/aiAccount/virtual-pay-core') : require(name),
    console }
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../cloudfunctions/aiAccount/index.js'), 'utf8'), accountScope)
  const catalog = () => vm.runInNewContext('paymentConfig()', accountScope)
  assert.equal(catalog().enabled, true)
  assert.equal(catalog().products[2].label, products[2].label)
  assert.equal(catalog().products[2].grant.aiPaidCredits, 500)
  accountScope.process.env.VIRTUAL_PAY_PRODUCTS_JSON = JSON.stringify(products)
  accountScope.process.env.VIRTUAL_PAY_PRODUCTS_B64 = 'invalid-base64!'
  assert.equal(catalog().enabled, false, 'invalid B64 must not silently select legacy catalog')
  accountScope.process.env.VIRTUAL_PAY_PRODUCTS_B64 = Buffer.from('invalid JSON', 'utf8').toString('base64')
  assert.equal(catalog().products.length, 0)
  delete accountScope.process.env.VIRTUAL_PAY_PRODUCTS_B64
  assert.equal(catalog().products.length, 3, 'legacy JSON works when B64 is absent')
  console.log('Checkout UTF-8 B64 roundtrip, legacy key removal, runtime precedence/fallback: PASS')
  let requests = 0
  await challenge('new-token', async url => {
    assert.equal(url.pathname, '/virtualPayNotify')
    assert.ok(url.searchParams.get('timestamp'))
    requests++
    return { status: requests === 1 ? 200 : 401, text: async () => url.searchParams.get('echostr') }
  })
  assert.equal(requests, 2)

  // Execute the actual callback handler with an isolated transactional database.
  const rows = new Map()
  const collection = store => name => ({ doc: id => ({
    get: async () => ({ data: store.get(`${name}/${id}`) || null }),
    set: async row => store.set(`${name}/${id}`, structuredClone(row)),
    update: async patch => store.set(`${name}/${id}`, { ...store.get(`${name}/${id}`), ...patch }),
  }) })
  const db = {
    createCollection: async () => {}, serverDate: () => 123456,
    startTransaction: async () => {
      const staged = new Map(rows)
      return { collection: collection(staged), rollback: async () => {}, commit: async () => { rows.clear(); for (const [k,v] of staged) rows.set(k,v) } }
    },
  }
  const token = 'test-only-token'
  const scope = { exports: {}, process: { env: { VIRTUAL_PAY_MESSAGE_TOKEN: token } },
    require: name => name === '@cloudbase/node-sdk' ? { init: () => ({ database: () => db }) } : name.startsWith('./') ? require(path.join(__dirname,'../cloudfunctions/virtualPayNotify',name)) : require(name),
    console, URLSearchParams, Buffer }
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../cloudfunctions/virtualPayNotify/index.js'), 'utf8'), scope)
  const main = scope.exports.main
  const query = { timestamp: '1788888888', nonce: 'test-nonce', echostr: 'challenge-ok' }
  query.signature = crypto.createHash('sha1').update([token, query.timestamp, query.nonce].sort().join('')).digest('hex')
  assert.equal((await main({ httpMethod: 'GET', queryStringParameters: query })).body, 'challenge-ok')
  assert.equal((await main({ httpMethod: 'GET', queryStringParameters: query, body: '' })).body, 'challenge-ok')
  assert.equal((await main({ httpMethod: 'GET', queryStringParameters: { ...query, signature: '0'.repeat(40) }, body: '' })).statusCode, 401)
  assert.equal((await main({ httpMethod: 'GET', queryStringParameters: { ...query, signature: '0'.repeat(40) } })).statusCode, 401)
  const id = x => crypto.createHash('sha256').update(x).digest('hex').slice(0, 32)
  const order = 'test-order', owner = 'synthetic-owner'
  const orderKey = `cell_diary_virtual_pay_orders/${id(`pay|${order}`)}`
  rows.set(orderKey, { ownerOpenId: owner, productId: 'starter_bundle', status: 'pending', priceCents: 1490, env: 0, grant: products[2].grant })
  const event = { httpMethod: 'POST', queryStringParameters: query, body: JSON.stringify({
    Event: 'xpay_goods_deliver_notify', OutTradeNo: order, OpenId: owner, Env: 0,
    GoodsInfo: { ProductId: 'starter_bundle', ActualPrice: 1490, Quantity: 1 },
    WeChatPayInfo: { TransactionId: 'synthetic-transaction' },
  }) }
  assert.equal(JSON.parse((await main(event)).body).ErrCode, 0)
  const first = structuredClone(rows.get(`cell_diary_storage_usage/${id(owner)}`))
  assert.equal(rows.get(orderKey).status, 'fulfilled')
  assert.equal(first.aiCreditsPaidBalance, 500)
  assert.equal(first.quotaBytes, 1073741824)
  assert.ok(first.planExpiresAt > Date.now() + 364 * 86400000)
  assert.equal(JSON.parse((await main(event)).body).ErrCode, 0)
  assert.deepEqual(rows.get(`cell_diary_storage_usage/${id(owner)}`), first)
  assert.equal([...rows.keys()].filter(k => k.startsWith('cell_diary_payment_ledger/')).length, 1)
  const refund = { ...event, body: JSON.stringify({ Event: 'xpay_refund_notify', OutTradeNo: order, RefundFee: 1490 }) }
  assert.equal(JSON.parse((await main(refund)).body).ErrCode, 0)
  assert.equal(rows.get(orderKey).status, 'refund_pending_review')
  const refunded = structuredClone([...rows])
  assert.equal(JSON.parse((await main(refund)).body).ErrCode, 0)
  assert.deepEqual([...rows], refunded, 'duplicate refund is a no-op')
  assert.equal(JSON.parse((await main(event)).body).ErrCode, 0)
  assert.deepEqual([...rows], refunded, 'delivery after refund cannot grant or overwrite either ledger')
  // Durable ledger still prevents grants if a legacy/manual process changes status.
  rows.set(orderKey, { ...rows.get(orderKey), status: 'pending', fulfilledAt: 0 })
  assert.equal(JSON.parse((await main(event)).body).ErrCode, 0)
  assert.deepEqual(rows.get(`cell_diary_storage_usage/${id(owner)}`), first)
  const earlierOrder = 'refund-before-delivery'
  const earlierKey = `cell_diary_virtual_pay_orders/${id(`pay|${earlierOrder}`)}`
  rows.set(earlierKey, { ownerOpenId: owner, productId: 'starter_bundle', status: 'pending', priceCents: 1490, env: 0, grant: products[2].grant })
  const withOrder = payload => ({ ...event, body: JSON.stringify({ ...payload, OutTradeNo: earlierOrder }) })
  assert.equal(JSON.parse((await main(withOrder(JSON.parse(refund.body)))).body).ErrCode, 0)
  assert.equal(JSON.parse((await main(withOrder(JSON.parse(event.body)))).body).ErrMsg, 'PAYMENT_REFUND_REVIEW_REQUIRED')
  assert.deepEqual(rows.get(`cell_diary_storage_usage/${id(owner)}`), first, 'refund-first delivery cannot grant')
  assert.equal(rows.get(earlierKey).status, 'refund_pending_review')
  const xmlOrder='xml-legacy-compatible'
  rows.set(`cell_diary_virtual_pay_orders/${id(`pay|${xmlOrder}`)}`,{ownerOpenId:owner,productId:'AI_200',status:'pending',priceCents:390,env:0,grant:{aiPaidCredits:200}})
  const xmlEvent={...event,body:`<xml><Event><![CDATA[xpay_goods_deliver_notify]]></Event><OutTradeNo>${xmlOrder}</OutTradeNo><OpenId>${owner}</OpenId><Env>0</Env><GoodsInfo><ProductId>AI_200</ProductId><ActualPrice>390</ActualPrice><Quantity>1</Quantity></GoodsInfo><WeChatPayInfo><MchOrderNo>000platform-id</MchOrderNo><TransactionId>transaction-xml</TransactionId></WeChatPayInfo></xml>`}
  const xmlResponse=await main(xmlEvent)
  assert.match(xmlResponse.headers['Content-Type'],/application\/xml/)
  assert.match(xmlResponse.body,/<ErrCode>0<\/ErrCode>/)
  assert.equal(rows.get(`cell_diary_virtual_pay_orders/${id(`pay|${xmlOrder}`)}`).wxOrderId,'000platform-id')
  const xmlWallet=structuredClone(rows.get(`cell_diary_storage_usage/${id(owner)}`))
  assert.match((await main(xmlEvent)).body,/<ErrCode>0<\/ErrCode>/)
  assert.deepEqual(rows.get(`cell_diary_storage_usage/${id(owner)}`),xmlWallet)
  console.log('Refund/delivery reordering, replay and durable grant ledger: PASS')
  console.log('Setup merge/fail-closed/catalog/challenge + actual callback sequential replay: PASS')
}
test().catch(error => { console.error(error); process.exitCode = 1 })
