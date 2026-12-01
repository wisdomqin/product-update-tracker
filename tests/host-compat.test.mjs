import test from 'node:test'
import assert from 'node:assert/strict'
import { createDailyTask, deleteTask, isRootAgent, rootAgents, taskSessionId } from '../dsh/host-compat.js'

const agent = (id, depth = 0, subagentDepth) => ({ session: { id, header: { delegationDepth: depth } }, options: { subagentDepth } })

function registry(agents) {
  const byId = new Map(agents.map((item) => [item.session.id, item]))
  return { get: (id) => byId.get(id), list: () => [...agents] }
}

test('uses AgentRegistry.roots() when the host still provides it', () => {
  const root = agent('a')
  const child = agent('b')
  const agents = { ...registry([root, child]), roots: () => [root] }
  assert.equal(isRootAgent(agents, root), true)
  assert.equal(isRootAgent(agents, child), false)
  assert.deepEqual(rootAgents(agents), [root])
})

test('identifies root agents by delegation depth on Harness 0.2.2-rc.5', () => {
  const root = agent('root')
  const delegated = agent('child', 1)
  const runtimeChild = agent('runtime', 0, 2)
  const agents = registry([root, delegated, runtimeChild])
  assert.equal(isRootAgent(agents, root), true)
  assert.equal(isRootAgent(agents, delegated), false)
  assert.equal(isRootAgent(agents, runtimeChild), false)
  assert.deepEqual(rootAgents(agents), [root])
})

test('rejects agents that are no longer live in the registry', () => {
  const live = agent('same')
  const stale = agent('same')
  assert.equal(isRootAgent(registry([live]), stale), false)
  assert.equal(isRootAgent(registry([live]), undefined), false)
})

test('reads the target session from either task shape', () => {
  assert.equal(taskSessionId({ sessionId: 's1' }), 's1')
  assert.equal(taskSessionId({ target: { kind: 'session', sessionId: 's2' } }), 's2')
})

test('creates and deletes Host-wide daily tasks through the 0.2.2 API', async () => {
  const calls = []
  const schedule = {
    create: async (...args) => { calls.push(['create', ...args]); return { id: 't1' } },
    edit: async (...args) => { calls.push(['edit', ...args]); return { deleted: true } },
  }
  const signal = new AbortController().signal
  const daily = { time: '11:00:00', time_zone: 'Asia/Shanghai' }
  await createDailyTask(schedule, 's1', { title: '标题', prompt: '提示', daily }, signal)
  await deleteTask(schedule, { id: 't1', target: { kind: 'session', sessionId: 's1' } }, signal)
  assert.deepEqual(calls, [
    ['create', { title: '标题', prompt: '提示', timing: { kind: 'daily', daily }, target: { kind: 'session', sessionId: 's1' } }, undefined, signal],
    ['edit', { id: 't1', action: 'delete' }, undefined, signal],
  ])
})

test('keeps the per-session reminder API for earlier Desktop releases', async () => {
  const calls = []
  const schedule = {
    create: async (...args) => { calls.push(['create', ...args]); return { id: 't1' } },
    delete: async (...args) => { calls.push(['delete', ...args]); return { deleted: true } },
  }
  const daily = { time: '11:00:00', time_zone: 'UTC' }
  await createDailyTask(schedule, 's1', { title: '标题', prompt: '提示', daily })
  await deleteTask(schedule, { id: 't1', sessionId: 's1' })
  assert.deepEqual(calls, [
    ['create', 's1', { title: '标题', prompt: '提示', daily }, undefined],
    ['delete', { sessionId: 's1', id: 't1' }, undefined],
  ])
})
