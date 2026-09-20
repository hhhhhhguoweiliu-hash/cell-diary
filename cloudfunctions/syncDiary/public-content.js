'use strict'
const actions = new Set(['createLab', 'joinLab', 'publishHelpCase', 'updateHelpCase', 'updateHelpPoster', 'addHelpFeedback', 'resolveHelpCase'])
const clean = (value, limit) => String(value == null ? '' : value).trim().slice(0, limit)
function publicText(action, event) {
  if (action === 'updateHelpPoster') return []
  if (action === 'createLab') return [clean(event.name, 80), clean(event.displayName, 40)]
  if (action === 'joinLab') return [clean(event.displayName, 40)]
  if (action === 'resolveHelpCase') return [clean(event.actualAction, 500), clean(event.outcomeNote, 800)]
  if (action === 'addHelpFeedback') return [clean(event.displayName, 40), clean(event.note, 800), ...(Array.isArray(event.suggestions) ? event.suggestions.slice(0, 10).map(value => clean(value, 100)) : [])]
  const context = event.context || {}
  return [clean(event.question, 300), clean(event.displayName, 40), clean(context.cellName || event.cellName, 80),
    ...['passage', 'condition', 'operation', 'score', 'morphology', 'dayLabel', 'previousDayLabel'].map(key => clean(context[key], { passage:40, condition:160, operation:80, score:40, morphology:160, dayLabel:80, previousDayLabel:80 }[key]))]
}
function assertResult(result, kind) {
  if (!result || typeof result !== 'object') throw new Error(`${kind}_SECURITY_UNAVAILABLE`)
  const rawCode = result.errCode === undefined ? result.errcode : result.errCode
  if (rawCode === undefined || rawCode === null || rawCode === '') throw new Error(`${kind}_SECURITY_UNAVAILABLE`)
  const code = Number(result && (result.errCode === undefined ? result.errcode : result.errCode))
  if (code === 87014 || result?.result?.suggest === 'risky') throw new Error(`${kind}_SECURITY_REJECTED`)
  if (code !== 0 || (result?.result?.suggest && result.result.suggest !== 'pass')) throw new Error(`${kind}_SECURITY_UNAVAILABLE`)
}
function createPublicContentGuard(cloud) {
  return async function guard(action, event = {}) {
    if (!actions.has(action)) return // Private records, backups and deletes are not public submissions.
    const content = publicText(action, event).filter(Boolean).join('\n')
    if (content) {
      try { assertResult(await cloud.openapi.security.msgSecCheck({ content }), 'CONTENT') }
      catch (error) {
        if (error?.message === 'CONTENT_SECURITY_REJECTED' || Number(error?.errCode || error?.errcode) === 87014) throw new Error('CONTENT_SECURITY_REJECTED')
        throw new Error('CONTENT_SECURITY_UNAVAILABLE')
      }
    }
    if (!['publishHelpCase', 'updateHelpCase', 'updateHelpPoster'].includes(action) || !event.posterFileID) return
    const fileID = clean(event.posterFileID, 1000)
    // Only explicitly prepared sharing posters may be made public through this field.
    if (!/^cloud:\/\/[^/]+\/cell-diary-shares\//.test(fileID)) throw new Error('MEDIA_SECURITY_REJECTED')
    try {
      const downloaded = await cloud.downloadFile({ fileID }), buffer = downloaded?.fileContent
      if (!Buffer.isBuffer(buffer) || !buffer.length || buffer.length > 10 * 1024 * 1024) throw new Error('MEDIA_SECURITY_UNAVAILABLE')
      assertResult(await cloud.openapi.security.imgSecCheck({ media: { contentType: 'image/png', value: buffer } }), 'MEDIA')
    } catch (error) {
      if (error?.message === 'MEDIA_SECURITY_REJECTED' || Number(error?.errCode || error?.errcode) === 87014) throw new Error('MEDIA_SECURITY_REJECTED')
      throw new Error('MEDIA_SECURITY_UNAVAILABLE')
    }
  }
}
module.exports = { createPublicContentGuard, publicText }
