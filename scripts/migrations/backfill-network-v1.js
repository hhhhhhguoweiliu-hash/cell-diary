'use strict'

const crypto = require('crypto')

const USERS = 'cell_diary_users'
const IDENTITIES = 'cell_diary_auth_identities'
const PLANS = [
  ['cell_diary_cells', 'ownerOpenId', 'ownerUserId'],
  ['cell_diary_records', 'ownerOpenId', 'ownerUserId'],
  ['cell_diary_labs', 'ownerOpenId', 'ownerUserId'],
  ['cell_diary_help_cases', 'ownerOpenId', 'ownerUserId'],
  ['cell_diary_web_sessions', 'ownerOpenId', 'ownerUserId'],
  ['cell_diary_storage_usage', 'ownerOpenId', 'ownerUserId'],
  ['cell_diary_pair_codes', 'ownerOpenId', 'ownerUserId'],
  ['cell_diary_lab_members', 'memberOpenId', 'memberUserId'],
  ['cell_diary_help_responses', 'responderOpenId', 'responderUserId']
]

function hash(value) {
  return crypto.createHash('sha256').update(String(value == null ? '' : value)).digest('hex')
}

function stableUserId(openId) {
  return `usr_${hash(`cell-diary-user-v1:wechat-mini:${openId}`).slice(0, 24)}`
}

function identityDocId(openId) {
  return `identity_${hash(`wechat-mini:${openId}`).slice(0, 40)}`
}

function firstDoc(result) {
  const data = result && result.data
  return Array.isArray(data) ? (data[0] || null) : (data || null)
}

function isMissingCollection(error) {
  const text = String(error && `${error.code || ''} ${error.message || error.errMsg || ''}` || '').toLowerCase()
  return text.includes('not exist') || text.includes('not found') || text.includes('database_collection_not_exist')
}

function isExistingCollection(error) {
  const text = String(error && `${error.code || ''} ${error.message || error.errMsg || ''}` || '').toLowerCase()
  return text.includes('already exist') || text.includes('collection exist') || text.includes('resourceexist') || text.includes('409')
}

async function listAll(db, collectionName) {
  const output = []
  const pageSize = 100
  for (let offset = 0; ; offset += pageSize) {
    let result
    try {
      result = await db.collection(collectionName).skip(offset).limit(pageSize).get()
    } catch (error) {
      if (isMissingCollection(error)) return []
      throw error
    }
    const page = Array.isArray(result && result.data) ? result.data : []
    output.push(...page)
    if (page.length < pageSize) return output
  }
}

async function ensureCollection(db, name) {
  try {
    await db.createCollection(name)
  } catch (error) {
    if (!isExistingCollection(error)) throw error
  }
}

async function main() {
  const args = process.argv.slice(2)
  const apply = args.includes('--apply')
  const confirmation = (args.find(item => item.startsWith('--confirm-env=')) || '').slice('--confirm-env='.length)
  const envId = String(process.env.CLOUDBASE_ENV_ID || '').trim()
  if (!envId) throw new Error('CLOUDBASE_ENV_ID_REQUIRED')
  if (apply && confirmation !== envId) throw new Error('APPLY_REQUIRES_EXACT_CONFIRM_ENV')

  const tcb = require('@cloudbase/node-sdk')
  const app = tcb.init({ env: envId })
  const db = app.database()
  const startedAt = Date.now()
  const rowsByPlan = []
  const openIds = new Set()

  for (const [collection, legacyField, canonicalField] of PLANS) {
    const rows = await listAll(db, collection)
    rowsByPlan.push({ collection, legacyField, canonicalField, rows })
    for (const row of rows) if (row[legacyField]) openIds.add(String(row[legacyField]))
  }

  const summary = {
    mode: apply ? 'apply-additive' : 'dry-run',
    environment: envId,
    identitiesDiscovered: openIds.size,
    documentsScanned: 0,
    documentsNeedingBackfill: 0,
    documentsAlreadyMapped: 0,
    conflicts: 0,
    usersCreated: 0,
    identitiesCreated: 0,
    documentsUpdated: 0,
    collections: {}
  }

  for (const plan of rowsByPlan) {
    const stats = { scanned: plan.rows.length, needsBackfill: 0, alreadyMapped: 0, conflicts: 0, updated: 0 }
    for (const row of plan.rows) {
      const openId = String(row[plan.legacyField] || '')
      if (!openId) continue
      const expected = stableUserId(openId)
      if (row[plan.canonicalField]) {
        if (row[plan.canonicalField] === expected) stats.alreadyMapped++
        else stats.conflicts++
        continue
      }
      stats.needsBackfill++
    }
    summary.collections[plan.collection] = stats
    summary.documentsScanned += stats.scanned
    summary.documentsNeedingBackfill += stats.needsBackfill
    summary.documentsAlreadyMapped += stats.alreadyMapped
    summary.conflicts += stats.conflicts
    summary.documentsUpdated += stats.updated
  }

  const identityState = []
  for (const openId of openIds) {
    const userId = stableUserId(openId)
    const identityId = identityDocId(openId)
    let user = null
    let identity = null
    try { user = firstDoc(await db.collection(USERS).doc(userId).get()) } catch (error) {}
    try { identity = firstDoc(await db.collection(IDENTITIES).doc(identityId).get()) } catch (error) {}
    if (identity && identity.userId !== userId) summary.conflicts++
    identityState.push({ openId, userId, identityId, user, identity })
  }

  // Never begin an apply when an existing canonical mapping disagrees with the
  // deterministic migration plan. Such merges require explicit human review.
  if (apply && summary.conflicts) throw new Error('MIGRATION_CONFLICTS_REQUIRE_MANUAL_REVIEW')

  if (apply) {
    await ensureCollection(db, USERS)
    await ensureCollection(db, IDENTITIES)
    for (const { openId, userId, identityId, user, identity } of identityState) {
      if (!user) {
        await db.collection(USERS).doc(userId).set({
          id: userId,
          entityType: 'user',
          displayName: '微镜日记用户',
          avatarUrl: '',
          status: 'active',
          schemaVersion: 1,
          revision: 1,
          createdAt: startedAt,
          updatedAt: startedAt
        })
        summary.usersCreated++
      }
      if (!identity) {
        await db.collection(IDENTITIES).doc(identityId).set({
          id: identityId,
          entityType: 'auth_identity',
          userId,
          provider: 'wechat-mini',
          subject: openId,
          providerSubjectHash: hash(openId),
          legacyOpenId: openId,
          schemaVersion: 1,
          revision: 1,
          createdAt: startedAt,
          updatedAt: startedAt,
          verifiedAt: startedAt
        })
        summary.identitiesCreated++
      }
    }

    // Entity updates happen only after every identity is available. They add
    // canonical fields and migration metadata; legacy fields remain untouched.
    for (const plan of rowsByPlan) {
      const stats = summary.collections[plan.collection]
      for (const row of plan.rows) {
        const openId = String(row[plan.legacyField] || '')
        if (!openId || row[plan.canonicalField]) continue
        await db.collection(plan.collection).doc(row._id).update({
          [plan.canonicalField]: stableUserId(openId),
          migrationVersion: 'network-v1',
          migrationUpdatedAt: Date.now()
        })
        stats.updated++
        summary.documentsUpdated++
      }
    }
  }

  summary.elapsedMs = Date.now() - startedAt
  console.log(JSON.stringify(summary, null, 2))
  if (summary.conflicts) process.exitCode = 2
}

main().catch(error => {
  console.error(JSON.stringify({ success: false, error: String(error && error.message || 'MIGRATION_FAILED') }))
  process.exitCode = 1
})
