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

test('Web-style nested input is passed to the domain dispatcher', async () => {
  const store = new MemoryStore()
  const seen = []
  const service = {
    async dispatch(action, input, principal) {
      seen.push({ action, input, principal })
      return { cellId: input.cellId }
    }
  }
  const handler = createNetworkHandler({ store, service })
  const response = await handler({
    headers: {},
    body: JSON.stringify({ action: 'cells.get', input: { cellId: 'cell_from_web' } })
  }, {})
  assert.equal(response.statusCode, 200)
  assert.deepEqual(JSON.parse(response.body), { success: true, result: { cellId: 'cell_from_web' } })
  assert.deepEqual(seen, [{ action: 'cells.get', input: { cellId: 'cell_from_web' }, principal: null }])
})

test('Legacy/iOS-style flat input remains supported', async () => {
  const store = new MemoryStore()
  const service = {
    async dispatch(action, input) {
      return { action, cellId: input.cellId }
    }
  }
  const handler = createNetworkHandler({ store, service })
  const result = await handler({ action: 'cells.get', cellId: 'cell_from_ios' }, {})
  assert.deepEqual(result, { success: true, result: { action: 'cells.get', cellId: 'cell_from_ios' } })
})

test('Nested identity injection is rejected before dispatch', async () => {
  const store = new MemoryStore()
  const service = { async dispatch() { throw new Error('SHOULD_NOT_DISPATCH') } }
  const handler = createNetworkHandler({ store, service })
  const response = await handler({
    headers: {},
    body: JSON.stringify({ action: 'cells.get', input: { cellId: 'cell_x', userId: 'usr_fake' } })
  }, {})
  assert.equal(response.statusCode, 400)
  assert.deepEqual(JSON.parse(response.body), { success: false, error: 'DEV_IDENTITY_FORBIDDEN' })
})
