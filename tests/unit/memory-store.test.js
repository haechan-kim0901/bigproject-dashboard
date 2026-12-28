import { beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import { createMemoryStore } from '../../js/store/memory.js'

let store
beforeEach(() => { store = createMemoryStore({ code: 'demo' }) })

test('서로 다른 열을 고치면 둘 다 남는다', async () => {
  const t = await store.insert('tasks', { title: 'A' })
  await Promise.all([store.update('tasks', t.id, { title: 'B' }), store.update('tasks', t.id, { status: 'doing' })])
  const saved = (await store.loadAll()).tasks.find((x) => x.id === t.id)
  assert.equal(saved.title, 'B')
  assert.equal(saved.status, 'doing')
})

test('틀린 코드', async () => {
  await assert.rejects(store.signIn('wrong'), { kind: 'code' })
  assert.equal(await store.hasSession(), false)
  await store.signIn('demo')
  assert.equal(await store.hasSession(), true)
  await store.signOut()
  assert.equal(await store.hasSession(), false)
})

test('읽은 값을 고쳐도 저장된 값은 그대로', async () => {
  const data = await store.loadAll()
  data.weeks[0].submitted = true
  assert.equal((await store.loadAll()).weeks[0].submitted, false)
})

test('조원을 지우면 할 일은 담당자 없이 남는다', async () => {
  const member = await store.insert('members', { name: '팀원A' })
  const task = await store.insert('tasks', { title: 'A', assignee_id: member.id })
  await store.remove('members', member.id)
  const data = await store.loadAll()
  assert.equal(data.tasks.find((t) => t.id === task.id).assignee_id, null)
  assert.equal(data.members.length, 0)
})

test('주차와 단계는 각자의 키로 고친다', async () => {
  await store.update('weeks', 2, { due_time: '17:00' })
  await store.update('stages', 'review', { review_status: 'revise' })
  const data = await store.loadAll()
  assert.equal(data.weeks.find((w) => w.no === 2).due_time, '17:00')
  assert.equal(data.stages.find((s) => s.key === 'review').review_status, 'revise')
})

test('실패시킨 쓰기는 한 번만 실패하고 저장되지 않는다', async () => {
  store.failNext('network')
  await assert.rejects(store.insert('tasks', { title: 'A' }), { kind: 'network' })
  assert.equal((await store.loadAll()).tasks.length, 0)
  await store.insert('tasks', { title: 'A' })
  assert.equal((await store.loadAll()).tasks.length, 1)
})

test('없는 항목을 고치면 알 수 있다', async () => {
  await assert.rejects(store.update('tasks', 'none', { title: 'A' }), { kind: 'denied' })
})

test('바뀌면 알리고, 해제하면 멈춘다', async () => {
  let calls = 0
  const stop = store.subscribe({ onChange: () => { calls += 1 }, onStatus: () => {} })
  await store.insert('tasks', { title: 'A' })
  stop()
  await store.insert('tasks', { title: 'B' })
  assert.equal(calls, 1)
})
