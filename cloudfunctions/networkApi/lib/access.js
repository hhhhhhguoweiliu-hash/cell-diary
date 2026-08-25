'use strict'

const { normalizeVisibility } = require('./util')

function isOwner(resource, context) {
  if (!resource || !context || !context.userId) return false
  if (resource.ownerUserId && resource.ownerUserId === context.userId) return true
  const legacy = new Set(context.legacySubjects || [])
  return !!(resource.ownerOpenId && legacy.has(resource.ownerOpenId))
}

function canReadResource(resource, context = {}) {
  if (!resource) return false
  if (isOwner(resource, context)) return true

  // `link` was a legacy transport mode, never a canonical visibility.
  const visibility = normalizeVisibility(resource.visibility)
  if (visibility === 'public') return true
  if (!context.userId) return false
  if (visibility === 'members') {
    return Array.isArray(resource.allowedUserIds) && resource.allowedUserIds.includes(context.userId)
  }
  if (visibility === 'lab') {
    const labs = new Set(context.labIds || [])
    if (resource.labId && labs.has(resource.labId)) return true
    return Array.isArray(resource.allowedLabIds) && resource.allowedLabIds.some(id => labs.has(id))
  }
  return false
}

function canWriteResource(resource, context = {}) {
  return isOwner(resource, context)
}

function validateAccessPolicy(input = {}) {
  const visibility = normalizeVisibility(input.visibility)
  const allowedUserIds = Array.isArray(input.allowedUserIds) ? input.allowedUserIds : []
  const allowedLabIds = Array.isArray(input.allowedLabIds) ? input.allowedLabIds : []
  if (visibility === 'members' && !allowedUserIds.length) throw new Error('ALLOWED_MEMBERS_REQUIRED')
  if (visibility === 'lab' && !(input.labId || allowedLabIds.length)) throw new Error('ALLOWED_LAB_REQUIRED')
  return { visibility, allowedUserIds, allowedLabIds }
}

module.exports = { isOwner, canReadResource, canWriteResource, validateAccessPolicy }
