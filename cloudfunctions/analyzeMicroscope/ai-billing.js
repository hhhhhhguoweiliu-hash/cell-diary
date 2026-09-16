'use strict'
const crypto = require('crypto')
const USAGE = 'cell_diary_storage_usage', CHARGES = 'cell_diary_ai_charges', LEDGER = 'cell_diary_ai_ledger'
const hash = value => crypto.createHash('sha256').update(String(value)).digest('hex')
const first = result => Array.isArray(result && result.data) ? result.data[0] : result && result.data
function cost(value) {
  if (!Number.isSafeInteger(value) || value < 1) throw new Error('AI_COST_INVALID')
  return value
}
function wallet(row = {}, time = Date.now()) {
  const split = row.aiCreditsBonusBalance != null || row.aiCreditsPaidBalance != null
  const bonusExpiry = Number(row.aiCreditsBonusExpiresAt ?? 0)
  const bonus = bonusExpiry && bonusExpiry <= time ? 0 : Math.max(0, Number(split ? row.aiCreditsBonusBalance ?? 0 : row.aiCreditsBalance == null ? 30 : row.aiCreditsBalance))
  const paid = Math.max(0, Number(row.aiCreditsPaidBalance ?? 0))
  if (![bonus, paid, bonusExpiry].every(Number.isSafeInteger)) throw new Error('AI_WALLET_INVALID')
  return { bonus, paid, bonusExpiry, balance: bonus + paid }
}
function createBilling(db, clock = Date.now) {
  const usageId = owner => hash(owner).slice(0, 32)
  const chargeId = (owner, id) => `${hash(owner).slice(0, 12)}_${hash(id).slice(0, 24)}`
  const ledgerId = (owner, id, event) => hash(`${owner}|${id}|${event}`).slice(0, 40)
  async function transaction(work) {
    for (let attempt = 0; attempt < 4; attempt++) {
      const tx = await db.startTransaction()
      try { const result = await work(tx); await tx.commit(); return result }
      catch (error) {
        await tx.rollback().catch(() => {})
        const conflict = /transaction.?conflict|write.?conflict/i.test(String(error.code || '') + ' ' + String(error.message || ''))
        if (!conflict || attempt === 3) throw error
      }
    }
  }
  async function putWallet(tx, owner, row, bonus, paid, spent = 0) {
    const next = { ...row, ownerOpenId: owner, aiCreditsBonusBalance: bonus, aiCreditsPaidBalance: paid,
      aiCreditsBalance: bonus + paid, aiCreditsLifetimeSpent: Math.max(0, Number(row.aiCreditsLifetimeSpent || 0)) + spent,
      updatedAt: db.serverDate() }
    delete next._id; delete next._openid
    await tx.collection(USAGE).doc(usageId(owner)).set(next)
    return next
  }
  async function reserve(owner, reserveCost) {
    if (!owner) throw new Error('OPENID_REQUIRED')
    cost(reserveCost)
    if (reserveCost > 120) throw new Error('AI_COST_INVALID')
    const id = `chg_${clock()}_${crypto.randomBytes(16).toString('hex')}`
    const settlementToken = crypto.randomBytes(32).toString('hex')
    return transaction(async tx => {
      const row = first(await tx.collection(USAGE).doc(usageId(owner)).get()) || {}, w = wallet(row, clock())
      if (w.balance < reserveCost) throw new Error('AI_CREDIT_EXHAUSTED')
      const reservedBonus = Math.min(w.bonus, reserveCost), reservedPaid = reserveCost - reservedBonus
      await putWallet(tx, owner, row, w.bonus - reservedBonus, w.paid - reservedPaid)
      await tx.collection(CHARGES).doc(chargeId(owner, id)).set({ chargeId: id, ownerOpenId: owner,
        reservedCost: reserveCost, reservedBonus, reservedPaid, bonusExpiresAt: w.bonusExpiry,
        settlementTokenHash: hash(settlementToken), status: 'reserved', clientCreatedAt: clock(), createdAt: db.serverDate() })
      await tx.collection(LEDGER).doc(ledgerId(owner, id, 'reserve')).set({ ownerOpenId: owner, chargeId: id,
        type: 'reserve', deltaCredits: -reserveCost, bonusDelta: -reservedBonus, paidDelta: -reservedPaid, createdAt: db.serverDate() })
      return { chargeId: id, settlementToken, reservedCost: reserveCost, balance: w.balance - reserveCost }
    })
  }
  async function finish(owner, id, token, actualCost, usage = {}, refund = false) {
    if (!owner || !id || !token) throw new Error('AI_CHARGE_AUTH_REQUIRED')
    if (!refund) cost(actualCost)
    return transaction(async tx => {
      const ref = tx.collection(CHARGES).doc(chargeId(owner, id)), charge = first(await ref.get())
      if (!charge || charge.ownerOpenId !== owner) throw new Error('AI_CHARGE_NOT_FOUND')
      // A session alone cannot settle/refund another request's reservation.
      const expected = String(charge.settlementTokenHash || ''), actual = hash(token)
      if (expected.length !== actual.length || !crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(actual))) throw new Error('AI_CHARGE_AUTH_REQUIRED')
      const row = first(await tx.collection(USAGE).doc(usageId(owner)).get()) || {}, w = wallet(row, clock())
      if (charge.status === 'settled' && !refund) return { settled: true, cost: charge.actualCost, balance: w.balance, usage: row }
      if (charge.status === 'refunded' && refund) return { refunded: false, balance: w.balance, usage: row }
      if (charge.status !== 'reserved') throw new Error('AI_CHARGE_ALREADY_FINAL')
      const billed = refund ? 0 : Math.min(charge.reservedCost, actualCost)
      const bonusSpent = Math.min(charge.reservedBonus, billed), paidSpent = billed - bonusSpent
      const validBonus = !charge.bonusExpiresAt || charge.bonusExpiresAt > clock()
      const bonusBack = validBonus ? charge.reservedBonus - bonusSpent : 0
      const paidBack = charge.reservedPaid - paidSpent
      const next = await putWallet(tx, owner, row, w.bonus + bonusBack, w.paid + paidBack, billed)
      await ref.update({ status: refund ? 'refunded' : 'settled', actualCost: billed,
        inputTokens: Math.max(0, Math.floor(Number(usage.inputTokens) || 0)), outputTokens: Math.max(0, Math.floor(Number(usage.outputTokens) || 0)), completedAt: db.serverDate() })
      const event = refund ? 'refund' : 'settle'
      await tx.collection(LEDGER).doc(ledgerId(owner, id, event)).set({ ownerOpenId: owner, chargeId: id, type: event,
        actualCost: billed, deltaCredits: bonusBack + paidBack, bonusDelta: bonusBack, paidDelta: paidBack, createdAt: db.serverDate() })
      return { settled: !refund, refunded: refund, cost: billed, balance: next.aiCreditsBalance,
        pricingCapped: !refund && actualCost > charge.reservedCost, usage: next }
    })
  }
  return { reserve, settle: (owner, id, token, actual, usage) => finish(owner, id, token, actual, usage),
    refund: (owner, id, token) => finish(owner, id, token, 0, {}, true) }
}
function credits(inputTokens, outputTokens) { return Math.max(1, Math.ceil(inputTokens * 0.0006 + outputTokens * 0.0018)) }
function estimateReserve(text, images = 0, maxOutput = 2400) {
  return Math.min(120, Math.ceil(credits(Math.ceil(text.length / 1.8) + 1200 + images * 5000, maxOutput) * 1.25))
}
module.exports = { createBilling, wallet, credits, estimateReserve }
