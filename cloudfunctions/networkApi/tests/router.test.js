'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const { createNetworkHandler } = require('../index')
const { MemoryStore } = require('./memory-store')

test('status keeps the standard envelope and does not require a dev identity', async () => {
  const store = new MemoryStore()
  const handler = createNetworkHandler({ store })
  const result = await handler({ action: 'status' }, {})
  assert.deepEqual(result, { success: true, result: { authenticated: false, authMethod: null } })
})

test('HTTP errors keep the standard envelope inside an HTTP response', async () => {
  const store = new MemoryStore()
  const handler = createNetworkHandler({ store })
  const response = await handler({ headers: {}, body: JSON.stringify({ action: 'me', devUserId: 'usr_fake' }) }, {})
  assert.equal(response.statusCode, 400)
  assert.deepEqual(JSON.parse(response.body), { success: false, error: 'DEV_IDENTITY_FORBIDDEN' })
})
