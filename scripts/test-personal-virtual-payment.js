'use strict'
const assert = require('node:assert/strict'), crypto = require('crypto'), fs = require('fs'), path = require('path')
const { createPaymentStore } = require('../cloudfunctions/virtualPayNotify/payment-store')
const { createPaymentQuery, paidFields } = require('../cloudfunctions/aiAccount/payment-query')
const { decode, ack } = require('../cloudfunctions/virtualPayNotify/callback-codec')
const { paymentSupported } = require('../miniprogram/utils/virtual-pay-support')
const { buildSignedVirtualPayment } = require('../cloudfunctions/aiAccount/virtual-pay-core')
const { checkoutPatch } = require('./virtual-pay-config')
const hash = s => crypto.createHash('sha256').update(s).digest('hex').slice(0, 32)
function fakeDatabase() {
  const rows = new Map(); let queue = Promise.resolve()
  const collection = map => name => ({ doc: id => ({
    get: async () => ({ data: map.get(`${name}/${id}`) || null }),
    set: async row => map.set(`${name}/${id}`, structuredClone(row)),
    update: async patch => { assert.ok(map.has(`${name}/${id}`)); map.set(`${name}/${id}`, { ...map.get(`${name}/${id}`), ...patch }) }
  }), where: filter => ({ orderBy: () => ({ limit: count => ({ get: async () => ({ data: [...map.entries()].filter(([k, v]) => k.startsWith(name + '/') && filter.or.some(f => Object.entries(f).every(([a, b]) => v[a] === b))).map(([, v]) => v).sort((a, b) => (a.lastReconcileAt || 0) - (b.lastReconcileAt || 0)).slice(0, count) }) }) }) }) })
  const db = { collection: collection(rows), command: { or: or => ({ or }) }, createCollection: async () => {}, serverDate: () => 123,
    startTransaction: async () => {
      const wait = queue; let release; queue = new Promise(resolve => { release = resolve }); await wait
      const staged = new Map(rows); let ended = false
      const end = commit => { if (ended) return; ended = true; if (commit) { rows.clear(); for (const [k, v] of staged) rows.set(k, v) } release() }
      return { collection: collection(staged), commit: async () => end(true), rollback: async () => end(false) }
    }
  }
  return { db, rows }
}
async function main() {
  assert.equal(fs.readFileSync(path.join(__dirname, '../cloudfunctions/aiAccount/payment-store.js'), 'utf8'), fs.readFileSync(path.join(__dirname, '../cloudfunctions/virtualPayNotify/payment-store.js'), 'utf8'), 'both deployments must use identical fulfillment transactions')
  for (const [platform, version, expected] of [['ios', '8.0.67', false], ['ios', '8.0.68', true], ['ios', '8.0.100', true], ['ios', 'invalid', false], ['android', '8.0.50', true]]) {
    assert.equal(paymentSupported({ requestVirtualPayment() {}, getSystemInfoSync: () => ({ platform, version }) }), expected)
  }
  assert.equal(paymentSupported({}), false)
  assert.throws(() => checkoutPatch({ CD_VPAY_APP_KEY: 'test', CD_VPAY_OFFER_ID: 'test', CD_VPAY_PRODUCTS_JSON: '[]', CD_VPAY_ENV: '1' }), /PAY_ENV_INVALID/)
  assert.throws(() => buildSignedVirtualPayment({ appKey: 'x', offerId: 'x', sessionKey: 'x', product: {}, outTradeNo: 'test-order', env: 1 }), /PRODUCTION_REQUIRED/)
  const xml = '<xml><Event><![CDATA[xpay_goods_deliver_notify]]></Event><OutTradeNo>000123456789</OutTradeNo><OpenId>synthetic</OpenId><WeChatPayInfo><MchOrderNo>000123</MchOrderNo></WeChatPayInfo><GoodsInfo><ProductId>AI_200</ProductId><Quantity>1</Quantity></GoodsInfo></xml>'
  const parsed = decode(xml); assert.equal(parsed.body.WeChatPayInfo.MchOrderNo, '000123'); assert.equal(parsed.format, 'xml')
  assert.equal(decode(JSON.stringify(parsed.body)).format, 'json')
  assert.match(ack(0, '', 'xml').body, /<ErrCode>0<\/ErrCode>/)
  for (const input of ['<!DOCTYPE x [<!ENTITY a SYSTEM "file:///private">]><xml>&a;</xml>', '<xml><Event>a</Event><Event>b</Event></xml>', '<xml>', 'x'.repeat(65537)]) assert.throws(() => decode(input))
  const { db, rows } = fakeDatabase(), store = createPaymentStore(db)
  const local = { ownerOpenId: 'synthetic-owner', outTradeNo: 'synthetic-order-1', productId: 'AI_200', priceCents: 390, env: 0, status: 'pending', grant: { aiPaidCredits: 200 } }
  const key = x => `cell_diary_virtual_pay_orders/${hash('pay|' + x)}`
  rows.set(key(local.outTradeNo), local)
  const remote = { order_id: local.outTradeNo, status: 2, env_type: 1, order_type: 0, wx_order_id: 'platform-1', wxpay_order_id: 'transaction-1', order_fee: 390, paid_fee: 390, left_fee: 390, paid_time: 1788888888 }
  for (const status of [0, 1, 5, 6, 7, 8, 9, 10, 999, '2']) assert.equal(paidFields(local, { ...remote, status }), null)
  for (const patch of [{ order_id: 'other' }, { env_type: 2 }, { order_type: 1 }, { wx_order_id: '' }, { paid_fee: 1 }, { order_fee: 1 }, { left_fee: 0 }, { paid_time: 0 }]) assert.throws(() => paidFields(local, { ...remote, ...patch }), /MISMATCH/)
  let clock = 100000, tokenCalls = 0, queryCalls = 0, ackCalls = 0, ackFails = true
  const env = { WECHAT_MINIPROGRAM_APP_ID: 'app', WECHAT_MINIPROGRAM_APP_SECRET: 'secret', VIRTUAL_PAY_APP_KEY: 'key', VIRTUAL_PAY_ENV: '0', VIRTUAL_PAY_RECONCILE_ENABLED: '1' }
  const fetcher = async (url, options) => {
    const u = new URL(url), body = JSON.parse(options.body)
    if (u.pathname.endsWith('stable_token')) { tokenCalls++; assert.equal(body.force_refresh, false); return { ok: true, json: async () => ({ access_token: 'synthetic-token', expires_in: 7200 }) } }
    assert.equal(u.searchParams.get('pay_sig'), crypto.createHmac('sha256', env.VIRTUAL_PAY_APP_KEY).update(u.pathname + '&' + options.body).digest('hex'))
    assert.equal(body.env, 0); assert.equal(body.order_id, local.outTradeNo); assert.equal(body.out_trade_no, undefined)
    if (u.pathname.endsWith('query_order')) { queryCalls++; assert.equal(body.openid, local.ownerOpenId); return { ok: true, json: async () => ({ errcode: 0, order: remote }) } }
    assert.equal(u.pathname, '/xpay/notify_provide_goods'); ackCalls++
    if (ackFails) throw Error('synthetic upstream secret')
    return { ok: true, json: async () => ({ errcode: 0 }) }
  }
  const service = createPaymentQuery({ db, env, fetcher, clock: () => clock })
  await assert.rejects(service.reconcile(local, 'other-owner'), /NOT_FOUND/)
  assert.equal(queryCalls, 0)
  const racing = await Promise.allSettled([service.reconcile(local, local.ownerOpenId), store.fulfill({ ...paidFields(local, remote), source: 'callback' })])
  assert.ok(racing.some(x => x.status === 'rejected' && x.reason.message === 'PAYMENT_QUERY_UNAVAILABLE'))
  assert.equal(rows.get(`cell_diary_storage_usage/${hash(local.ownerOpenId)}`).aiCreditsPaidBalance, 200)
  assert.equal(rows.get(key(local.outTradeNo)).deliveryAckPending, true)
  ackFails = false; clock += 61000
  assert.equal((await service.due()).fulfilled, 1)
  assert.equal(rows.get(key(local.outTradeNo)).deliveryAckPending, false)
  assert.equal(rows.get(`cell_diary_storage_usage/${hash(local.ownerOpenId)}`).aiCreditsPaidBalance, 200)
  assert.equal(tokenCalls, 1); assert.equal(ackCalls, 2)
  const other = { ...local, outTradeNo: 'synthetic-order-2' }; rows.set(key(other.outTradeNo), other)
  await assert.rejects(store.fulfill({ ...paidFields(local, remote), outTradeNo: other.outTradeNo }), /PLATFORM_ORDER_CONFLICT/)
  assert.equal(rows.get(key(other.outTradeNo)).status, 'pending')
  const refunded = { ...local, outTradeNo: 'synthetic-refund', status: 'refund_pending_review', refundStatus: 'recorded' }
  rows.set(key(refunded.outTradeNo), refunded)
  assert.equal((await service.reconcile(refunded, local.ownerOpenId)).skipped, true)
  const stopped = createPaymentQuery({ db, env: { ...env, VIRTUAL_PAY_RECONCILE_ENABLED: '0' }, fetcher })
  assert.equal((await stopped.due()).disabled, true)
  console.log('Personal payment PASS: production only, iOS version, XML/JSON, raw-body query signing, platform ID uniqueness, callback/query race, ack retry without double grant, owner/refund/unknown-state guards')
}
main().catch(error => { console.error(error); process.exitCode = 1 })
