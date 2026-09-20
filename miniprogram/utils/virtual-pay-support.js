function atLeast(version, minimum) {
  const parts = String(version || '').split('.'), target = minimum.split('.')
  if (!/^\d+\.\d+\.\d+$/.test(String(version || ''))) return false
  for (let i = 0; i < target.length; i++) {
    if (Number(parts[i]) > Number(target[i])) return true
    if (Number(parts[i]) < Number(target[i])) return false
  }
  return true
}
function paymentSupported(api) {
  if (typeof api.requestVirtualPayment !== 'function') return false
  let info = {}
  try { info = typeof api.getSystemInfoSync === 'function' ? api.getSystemInfoSync() : {} } catch (_) { return false }
  return String(info.platform || '').toLowerCase() !== 'ios' || atLeast(info.version, '8.0.68')
}
module.exports = { atLeast, paymentSupported }
