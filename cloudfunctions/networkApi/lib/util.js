'use strict'

const crypto = require('crypto')
const { VISIBILITIES } = require('./constants')

function hash(value) {
  return crypto.createHash('sha256').update(String(value == null ? '' : value)).digest('hex')
}

function clean(value, max = 500) {
  return String(value == null ? '' : value).trim().slice(0, max)
}

function clone(value) {
  return value == null ? value : JSON.parse(JSON.stringify(value))
}

function cleanArray(value, maxItems = 50, maxLength = 160) {
  return [...new Set((Array.isArray(value) ? value : [])
    .map(item => clean(item, maxLength))
    .filter(Boolean))].slice(0, maxItems)
}

function finiteNumber(value, fallback = null) {
  const number = Number(value)
  return Number.isFinite(number) ? number : fallback
}

function normalizeVisibility(value) {
  return VISIBILITIES.includes(value) ? value : 'private'
}

function boundedObject(value, maxBytes = 100000) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {}
  const json = JSON.stringify(value)
  if (Buffer.byteLength(json, 'utf8') > maxBytes) throw new Error('PAYLOAD_TOO_LARGE')
  return JSON.parse(json)
}

function newId(prefix) {
  return `${prefix}_${crypto.randomUUID().replace(/-/g, '')}`
}

function identityDocId(provider, subject) {
  return `identity_${hash(`${provider}:${subject}`).slice(0, 40)}`
}

function stableUserId(provider, subject) {
  return `usr_${hash(`cell-diary-user-v1:${provider}:${subject}`).slice(0, 24)}`
}

function legacyDocId(owner, id) {
  return `${hash(owner).slice(0, 12)}_${hash(id).slice(0, 20)}`
}

function mergeDocs(groups) {
  const map = new Map()
  for (const item of groups.flat()) {
    if (!item) continue
    const key = item._id || item.id || item.localId || JSON.stringify(item)
    map.set(key, item)
  }
  return [...map.values()]
}

function publicDoc(raw) {
  const value = clone(raw || {})
  for (const key of [
    '_id', '_openid', 'ownerOpenId', 'memberOpenId', 'responderOpenId',
    'legacyOpenId', 'providerSubject', 'providerSubjectHash', 'tokenHash',
    'shareTokenHash', 'cloudUpdatedAt', 'clientUpdatedAt', 'localId'
  ]) delete value[key]
  if (Object.prototype.hasOwnProperty.call(value, 'visibility')) value.visibility = normalizeVisibility(value.visibility)
  return value
}

function failIf(condition, code) {
  if (condition) throw new Error(code)
}

module.exports = {
  hash,
  clean,
  clone,
  cleanArray,
  finiteNumber,
  normalizeVisibility,
  boundedObject,
  newId,
  identityDocId,
  stableUserId,
  legacyDocId,
  mergeDocs,
  publicDoc,
  failIf
}
