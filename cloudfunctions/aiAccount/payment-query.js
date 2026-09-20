'use strict'
const crypto = require('crypto')
const { createPaymentStore } = require('./payment-store')
const ORDERS = 'cell_diary_virtual_pay_orders'
function createPaymentQuery({ db, env = process.env, fetcher = fetch, clock = Date.now }) {
  const store = createPaymentStore(db)
  let cached, inflight
  async function token() {
    if (cached && cached.until > clock()) return cached.value
    if (inflight) return inflight
    inflight = (async () => {
      const appid = env.WECHAT_MINIPROGRAM_APP_ID, secret = env.WECHAT_MINIPROGRAM_APP_SECRET
      if (!appid || !secret) throw Error('PAYMENT_QUERY_CONFIG_REQUIRED')
      const result = await post('https://api.weixin.qq.com/cgi-bin/stable_token', JSON.stringify({ grant_type: 'client_credential', appid, secret, force_refresh: false }))
      if (!result.access_token || !Number.isFinite(result.expires_in) || result.expires_in < 120) throw Error('PAYMENT_QUERY_TOKEN_FAILED')
      cached = { value: result.access_token, until: clock() + (result.expires_in - 60) * 1000 }
      return cached.value
    })().finally(() => { inflight = null })
    return inflight
  }
  async function post(url, body) {
    try {
      const response = await fetcher(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, redirect: 'error', signal: AbortSignal.timeout(8000) })
      if (!response.ok) throw Error('HTTP')
      const result = await response.json()
      if (!result || typeof result !== 'object' || (result.errcode !== undefined && result.errcode !== 0)) throw Error('API')
      return result
    } catch (_) { throw Error('PAYMENT_QUERY_UNAVAILABLE') }
  }
  async function api(uri, payload) {
    if (!['/xpay/query_order', '/xpay/notify_provide_goods'].includes(uri)) throw Error('PAYMENT_QUERY_PATH_INVALID')
    if (!env.VIRTUAL_PAY_APP_KEY || String(env.VIRTUAL_PAY_ENV || '0') !== '0') throw Error('PAYMENT_QUERY_CONFIG_REQUIRED')
    const body = JSON.stringify(payload)
    const sig = crypto.createHmac('sha256', env.VIRTUAL_PAY_APP_KEY).update(`${uri}&${body}`, 'utf8').digest('hex')
    return post(`https://api.weixin.qq.com${uri}?access_token=${encodeURIComponent(await token())}&pay_sig=${sig}`, body)
  }
  async function query(order) {
    if (!order || order.env !== 0 || !order.ownerOpenId || !order.outTradeNo) throw Error('PAYMENT_QUERY_ORDER_INVALID')
    const result = await api('/xpay/query_order', { openid: order.ownerOpenId, env: 0, order_id: order.outTradeNo })
    if (result.errcode !== 0 || !result.order || result.order.order_id !== order.outTradeNo) throw Error('PAYMENT_QUERY_RESPONSE_INVALID')
    return result.order
  }
  async function recover(order) {
    const remote = await query(order)
    const fields = paidFields(order, remote)
    if (!fields) return { pending: true }
    await store.fulfill(fields)
    // Commit entitlements before notifying the platform. A failed ack is retried separately.
    const ack = await api('/xpay/notify_provide_goods', { order_id: order.outTradeNo, env: 0 })
    if (ack.errcode !== 0) throw Error('PAYMENT_DELIVERY_ACK_FAILED')
    await db.collection(ORDERS).doc(store.orderDocId(order.outTradeNo)).update({ deliveryAckPending: false })
    return { fulfilled: true }
  }
  async function reconcile(order, owner) {
    if (!order || (owner && order.ownerOpenId !== owner)) throw Error('PAYMENT_ORDER_NOT_FOUND')
    if (env.VIRTUAL_PAY_RECONCILE_ENABLED !== '1') return { disabled: true }
    const tx = await db.startTransaction(), id = store.orderDocId(order.outTradeNo)
    let current
    try {
      current = store.firstDoc(await tx.collection(ORDERS).doc(id).get())
      if (!current || (owner && current.ownerOpenId !== owner)) throw Error('PAYMENT_ORDER_NOT_FOUND')
      if(current.refundStatus==='recorded'||current.status==='refund_pending_review'||current.status==='refunded'){
        await tx.collection(ORDERS).doc(id).update({deliveryAckPending:false,lastReconcileAt:clock()});await tx.commit();return {skipped:true}
      }
      if ((current.status !== 'pending' && !current.deliveryAckPending) || current.refundStatus === 'recorded' || current.status === 'refund_pending_review' || Number(current.reconcileLeaseUntil || 0) > clock()) {
        await tx.rollback(); return { skipped: true }
      }
      await tx.collection(ORDERS).doc(id).update({ lastReconcileAt: clock(), reconcileLeaseUntil: clock() + 60000 })
      await tx.commit()
    } catch (error) { await tx.rollback().catch(() => {}); throw error }
    return recover(current)
  }
  async function due() {
    if (env.VIRTUAL_PAY_RECONCILE_ENABLED !== '1') return { disabled: true }
    const rows = await db.collection(ORDERS).where(db.command.or([{ status: 'pending' }, { deliveryAckPending: true }])).orderBy('lastReconcileAt', 'asc').limit(5).get()
    const summary = { checked: 0, fulfilled: 0, failed: 0 }
    for (const row of rows.data || []) {
      summary.checked++
      try { if ((await reconcile(row)).fulfilled) summary.fulfilled++ } catch (_) { summary.failed++ }
    }
    return summary
  }
  return { query, reconcile, due }
}
function paidFields(order, remote) {
  // Only explicitly paid/delivering/delivered states. Refund, closed and unknown states never grant.
  if (![2, 3, 4].includes(remote.status)) return null
  if (remote.order_id !== order.outTradeNo || remote.env_type !== 1 || remote.order_type !== 0 ||
      !remote.wx_order_id || typeof remote.wx_order_id !== 'string' ||
      remote.order_fee !== order.priceCents || remote.paid_fee !== order.priceCents || remote.left_fee !== remote.paid_fee ||
      !Number.isSafeInteger(remote.paid_time) || remote.paid_time <= 0) throw Error('PAYMENT_QUERY_MISMATCH')
  return { outTradeNo: order.outTradeNo, openId: order.ownerOpenId, productId: order.productId, env: 0,
    quantity: 1, actualPrice: remote.paid_fee, wxOrderId: remote.wx_order_id,
    transactionId: remote.wxpay_order_id || '', paidTime: remote.paid_time, retryTimes: 0, source: 'query' }
}
module.exports = { createPaymentQuery, paidFields }
