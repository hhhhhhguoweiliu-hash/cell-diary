'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const { canReadResource, validateAccessPolicy } = require('../lib/access')

test('private is the fail-closed default and lab membership does not widen it', () => {
  const context = { userId: 'usr_b', legacySubjects: ['openid_b'], labIds: ['lab_1'] }
  assert.equal(canReadResource({ ownerUserId: 'usr_a', labId: 'lab_1' }, context), false)
  assert.equal(canReadResource({ ownerUserId: 'usr_a', visibility: 'private', labId: 'lab_1' }, context), false)
  assert.equal(canReadResource({ ownerUserId: 'usr_a', visibility: 'lab', labId: 'lab_1' }, context), true)
})

test('legacy visibility=link is not treated as a readable visibility', () => {
  assert.equal(canReadResource({ ownerUserId: 'usr_a', visibility: 'link' }, { userId: 'usr_b' }), false)
})

test('members and lab policies require an explicit target', () => {
  assert.throws(() => validateAccessPolicy({ visibility: 'members' }), /ALLOWED_MEMBERS_REQUIRED/)
  assert.throws(() => validateAccessPolicy({ visibility: 'lab' }), /ALLOWED_LAB_REQUIRED/)
})
