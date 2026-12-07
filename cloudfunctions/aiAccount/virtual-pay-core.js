const crypto = require('crypto')

function integer(value, min = 0, max = Number.MAX_SAFE_INTEGER) {
  const n = Math.floor(Number(value || 0))
  return Math.max(min, Math.min(max, Number.isFinite(n) ? n : min))
}

function clean(value, max = 200) {
  return String(value == null ? '' : value).trim().slice(0, max)
}

function hmacSha256(key, text) {
  return crypto.createHmac('sha256', String(key || '')).update(String(text || ''), 'utf8').digest('hex')
}

function stableJson(value) {
  const out = {}
  Object.keys(value || {}).sort().forEach((key) => {
    const item = value[key]
    if (item !== undefined) out[key] = item
  })
  return JSON.stringify(out)
}

function createOutTradeNo(prefix = 'cd') {
  const stamp = new Date().toISOString().replace(/[-:TZ.]/g, '').slice(0, 14)
  return `${clean(prefix, 6) || 'cd'}${stamp}${crypto.randomBytes(7).toString('hex')}`.slice(0, 32)
}

function normalizeProduct(raw) {
  const productId = clean(raw && raw.productId, 64)
  const label = clean(raw && raw.label, 80)
  const description = clean(raw && raw.description, 180)
  const benefitText = clean(raw && raw.benefitText, 120)
  const kind = clean(raw && raw.kind, 40) || 'ai'
  const configuredPrice = raw && raw.priceCents
  const priceCents = typeof configuredPrice === 'number' || typeof configuredPrice === 'string' ? Number(configuredPrice) : NaN
  const grant = raw && raw.grant && typeof raw.grant === 'object' ? raw.grant : raw || {}
  const aiPaidCredits = integer(grant.aiPaidCredits, 0, 100000000)
  const spaceBytes = integer(grant.spaceBytes, 0, 1024 * 1024 * 1024 * 1024)
  const spaceDays = integer(grant.spaceDays, 0, 3650)
  const spacePlan = clean(grant.spacePlan || raw && raw.spacePlan, 80)
  if (!productId || !label || !Number.isSafeInteger(priceCents) || priceCents < 1 || priceCents > 100000000) return null
  if (!aiPaidCredits && !spaceBytes) return null
  return {
    productId,
    label,
    description,
    benefitText,
    kind,
    priceCents,
    priceText: `¥${(priceCents / 100).toFixed(2)}`,
    grant: { aiPaidCredits, spaceBytes, spaceDays, spacePlan },
  }
}

function normalizeProducts(value) {
  return (Array.isArray(value) ? value : []).map(normalizeProduct).filter(Boolean)
}

function buildSignedVirtualPayment({ offerId, appKey, sessionKey, product, outTradeNo, env = 0, currencyType = 'CNY' }) {
  if (!offerId || !appKey || !sessionKey || !product || !outTradeNo) throw new Error('PAYMENT_SIGN_INPUT_MISSING')
  if(Number(env)!==0||currencyType!=='CNY')throw new Error('PAYMENT_PRODUCTION_REQUIRED')
  if(!/^[A-Za-z0-9][A-Za-z0-9_-]{7,31}$/.test(outTradeNo))throw new Error('PAYMENT_ORDER_ID_INVALID')
  if (!Number.isSafeInteger(product.priceCents) || product.priceCents < 1 || product.priceCents > 100000000) throw new Error('PAYMENT_PRICE_INVALID')
  const attach = stableJson({ order: outTradeNo, v: 1 })
  const signPayload = {
    attach,
    buyQuantity: 1,
    currencyType: clean(currencyType, 12) || 'CNY',
    env: integer(env, 0, 1),
    goodsPrice: product.priceCents,
    offerId: String(offerId),
    outTradeNo: String(outTradeNo),
    productId: String(product.productId),
  }
  const signData = stableJson(signPayload)
  return {
    orderid: outTradeNo,
    outTradeNo,
    mode: 'short_series_goods',
    offerId: String(offerId),
    env: integer(env, 0, 1),
    signData,
    paySig: hmacSha256(appKey, `requestVirtualPayment&${signData}`),
    signature: hmacSha256(sessionKey, signData),
  }
}

function verifyMessageSignature(token, timestamp, nonce, signature) {
  const expected = crypto.createHash('sha1').update([String(token || ''), String(timestamp || ''), String(nonce || '')].sort().join('')).digest('hex')
  const actual = String(signature || '')
  if (!actual || actual.length !== expected.length) return false
  try { return crypto.timingSafeEqual(Buffer.from(actual), Buffer.from(expected)) } catch (_) { return false }
}

module.exports = {
  buildSignedVirtualPayment,
  createOutTradeNo,
  hmacSha256,
  normalizeProduct,
  normalizeProducts,
  stableJson,
  verifyMessageSignature,
}
