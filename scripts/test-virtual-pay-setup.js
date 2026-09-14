'use strict'
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const crypto = require('node:crypto')
const { parseCliJson, environment, mergeEnvironment, validateProducts, challenge } = require('./virtual-pay-config')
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
    require: name => name === '@cloudbase/node-sdk' ? { init: () => ({ database: () => db }) } : require(name),
    console, URLSearchParams, Buffer }
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../cloudfunctions/virtualPayNotify/index.js'), 'utf8'), scope)
  const main = scope.exports.main
  const query = { timestamp: '1788888888', nonce: 'test-nonce', echostr: 'challenge-ok' }
  query.signature = crypto.createHash('sha1').update([token, query.timestamp, query.nonce].sort().join('')).digest('hex')
  assert.equal((await main({ httpMethod: 'GET', queryStringParameters: query })).body, 'challenge-ok')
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
  console.log('Setup merge/fail-closed/catalog/challenge + actual callback sequential replay: PASS')
}
test().catch(error => { console.error(error); process.exitCode = 1 })
