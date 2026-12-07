const assert = require('assert')
const crypto = require('crypto')
const fs = require('fs')
const path = require('path')
const {
  buildSignedVirtualPayment,
  normalizeProducts,
  stableJson,
  verifyMessageSignature,
} = require('../cloudfunctions/aiAccount/virtual-pay-core')

const products = normalizeProducts([
  {
    productId: 'ai_200',
    label: 'AI 200 credits',
    priceCents: 390,
    priceText: '¥0.01',
    kind: 'ai',
    grant: { aiPaidCredits: 200 },
  },
  {
    productId: 'broken',
    label: 'broken',
    priceCents: 100,
  },
])
assert.strictEqual(products.length, 1, 'products without any entitlement grant must be rejected')
assert.strictEqual(products[0].priceText, '¥3.90')
assert.strictEqual(products[0].grant.aiPaidCredits, 200)
for (const priceCents of [undefined, null, '', 0, -1, 'free', true, 1.5, 100000001]) {
  assert.deepStrictEqual(normalizeProducts([{ ...products[0], priceCents }]), [], `invalid price: ${priceCents}`)
}
assert.strictEqual(normalizeProducts([{ ...products[0], priceCents: '390' }])[0].priceCents, 390)

const outTradeNo = 'cd20260908221800abcdef'
const signed = buildSignedVirtualPayment({
  offerId: '1450000000',
  appKey: 'app-key-test',
  sessionKey: 'session-key-test',
  product: products[0],
  outTradeNo,
  env: 0,
  currencyType: 'CNY',
})
assert.strictEqual(signed.mode, 'short_series_goods')
assert.throws(() => buildSignedVirtualPayment({
  offerId: 'test-offer', appKey: 'test-app', sessionKey: 'test-session',
  product: { ...products[0], priceCents: 0 }, outTradeNo,
}), /PAYMENT_PRICE_INVALID/)
assert.strictEqual(signed.outTradeNo, outTradeNo)
assert.strictEqual(
  signed.signData,
  '{"attach":"{\\"order\\":\\"cd20260908221800abcdef\\",\\"v\\":1}","buyQuantity":1,"currencyType":"CNY","env":0,"goodsPrice":390,"offerId":"1450000000","outTradeNo":"cd20260908221800abcdef","productId":"ai_200"}',
)
assert.strictEqual(signed.paySig, '2cfa5d83e185ae90b69e4a56f0d4ab54e39257d43552d554c89725513facb173')
assert.strictEqual(signed.signature, 'f6d37e13b126f9ebaa6e1a982630c7330dc973fbd10d47e81eec0d18b061cc90')

const token = 'callback-token'
const timestamp = '1788888888'
const nonce = 'nonce-1'
const signature = crypto.createHash('sha1').update([token, timestamp, nonce].sort().join('')).digest('hex')
assert.strictEqual(verifyMessageSignature(token, timestamp, nonce, signature), true)
assert.strictEqual(verifyMessageSignature(token, timestamp, nonce, 'bad'), false)
assert.strictEqual(stableJson({ z: 1, a: 2 }), '{"a":2,"z":1}')

const root = path.resolve(__dirname, '..')
const aiAccountSource = fs.readFileSync(path.join(root, 'cloudfunctions/aiAccount/index.js'), 'utf8')
const quotaSource = fs.readFileSync(path.join(root, 'miniprogram/pages/quota/quota.js'), 'utf8')
assert.ok(aiAccountSource.includes("doc(docId).set({data:order})"), 'wx-server-sdk order writes must wrap data in {data: ...}')
assert.ok(!aiAccountSource.includes("doc(docId).set(order)"), 'raw order object must not be passed directly to wx-server-sdk set()')
assert.ok(quotaSource.includes('paymentFailureCopy(stage)'), 'payment failures must be mapped to safe user-facing copy')
assert.ok(!quotaSource.includes("content:text,showCancel:false"), 'raw cloud-function stack traces must not be rendered to users')

console.log('Virtual payment signing, catalog validation, database contract, safe UI, and callback signature guards: PASS')
