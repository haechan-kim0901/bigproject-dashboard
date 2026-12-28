import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createSupabaseStore } from '../../js/store/supabase.js'

const TEAM_EMAIL = 'team@example.invalid'

// 부른 순서를 기록하고 정해 둔 답을 돌려주는 가짜 client
const make = ({ rows = [], error = null, status = 200, signInError = null } = {}) => {
  const calls = []
  const channel = {
    on: (type, filter, handler) => { channel.change = handler; return channel },
    subscribe: (handler) => { channel.status = handler; return channel },
  }
  const from = (table) => {
    const builder = {}
    for (const name of ['select', 'insert', 'update', 'delete', 'eq']) {
      builder[name] = (...args) => { calls.push([table, name, ...args]); return builder }
    }
    const data = typeof rows === 'function' ? rows(table) : rows
    builder.then = (resolve, reject) => Promise.resolve({ data, error, status }).then(resolve, reject)
    return builder
  }
  const client = {
    from,
    channel: () => channel,
    removeChannel: async () => { calls.push(['removeChannel']) },
    auth: {
      signInWithPassword: async (input) => { calls.push(['signIn', input]); return { error: signInError } },
      signOut: async (options) => { calls.push(['signOut', options]); return { error: null } },
      getSession: async () => ({ data: { session: null }, error: null }),
    },
  }
  return { calls, channel, client, store: createSupabaseStore({ client, teamEmail: TEAM_EMAIL, debounceMs: 5 }) }
}
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

test('팀 코드를 공용 계정의 비밀번호로 쓴다', async () => {
  const { store, calls } = make()
  await store.signIn('code')
  assert.deepEqual(calls[0], ['signIn', { email: TEAM_EMAIL, password: 'code' }])
})

test('나가기는 이 기기에만 적용된다', async () => {
  const { store, calls } = make()
  await store.signOut()
  assert.deepEqual(calls[0], ['signOut', { scope: 'local' }])
})

test('로그인 실패 이유를 구분한다', async () => {
  const kind = (signInError) => make({ signInError }).store.signIn('x').then(() => 'none', (error) => error.kind)
  assert.equal(await kind({ code: 'invalid_credentials', status: 400 }), 'code')
  assert.equal(await kind({ name: 'AuthRetryableFetchError', status: 0 }), 'network')
  assert.equal(await kind({ code: 'over_request_rate_limit', status: 429 }), 'limit')
})

test('바뀐 열만 보내고 저장된 행을 돌려준다', async () => {
  const { store, calls } = make({ rows: [{ no: 2, submitted: true }] })
  assert.deepEqual(await store.update('weeks', 2, { submitted: true }), { no: 2, submitted: true })
  assert.deepEqual(calls, [['weeks', 'update', { submitted: true }], ['weeks', 'eq', 'no', 2], ['weeks', 'select']])
})

test('고친 행이 없으면 알린다', async () => {
  await assert.rejects(make({ rows: [] }).store.update('tasks', 'x', { title: 'a' }), { kind: 'denied' })
})

test('이미 지워진 행을 지우는 것은 실패가 아니다', async () => {
  await make({ rows: null, status: 204 }).store.remove('tasks', 'x')
})

test('저장 실패 이유를 구분한다', async () => {
  const kind = (options) => make(options).store.insert('tasks', {}).then(() => 'none', (error) => error.kind)
  assert.equal(await kind({ error: { message: 'TypeError: Failed to fetch', code: '' }, status: 0 }), 'network')
  assert.equal(await kind({ error: { code: '42501' }, status: 403 }), 'denied')
  assert.equal(await kind({ error: { code: 'PGRST301' }, status: 401 }), 'denied')
  assert.equal(await kind({ error: { code: '23514' }, status: 400 }), 'unknown')
})

test('모든 표를 읽고, 권한이 없어 비어 있으면 알린다', async () => {
  const data = await make({ rows: (table) => (table === 'settings' ? [{ id: 1, team_name: 'A' }] : []) }).store.loadAll()
  assert.deepEqual(Object.keys(data).sort(), ['deliverables', 'links', 'members', 'scrum_entries', 'settings', 'stages', 'tasks', 'weeks'])
  assert.equal(data.settings.team_name, 'A')
  await assert.rejects(make({ rows: [] }).store.loadAll(), { kind: 'denied' })
})

test('알림을 모아 한 번만 전하고, 다시 연결되면 online을 알린다', async () => {
  const { store, channel, calls } = make()
  let changes = 0
  const statuses = []
  const stop = store.subscribe({ onChange: () => { changes += 1 }, onStatus: (status) => statuses.push(status) })
  channel.change(); channel.change(); channel.change()
  await pause(20)
  assert.equal(changes, 1)
  channel.status('SUBSCRIBED'); channel.status('CHANNEL_ERROR'); channel.status('SUBSCRIBED')
  assert.deepEqual(statuses, ['online', 'offline', 'online'])
  channel.change()
  stop()
  channel.status('CLOSED')
  await pause(20)
  assert.equal(changes, 1)
  assert.equal(statuses.length, 3)
  assert.deepEqual(calls.at(-1), ['removeChannel'])
})

test('같은 항목의 저장은 누른 순서대로 보낸다', async () => {
  const order = []
  let delay = 20
  const from = () => {
    let patch
    const builder = {
      update: (value) => { patch = value; return builder },
      eq: () => builder,
      select: () => builder,
      then: (resolve) => {
        const ms = delay
        delay = 0
        setTimeout(() => { order.push(patch.done); resolve({ data: [patch], error: null, status: 200 }) }, ms)
      },
    }
    return builder
  }
  const store = createSupabaseStore({ client: { from }, teamEmail: TEAM_EMAIL })
  await Promise.all([store.update('deliverables', 'a', { done: true }), store.update('deliverables', 'a', { done: false })])
  assert.deepEqual(order, [true, false])
})
