import { test } from 'node:test'
import assert from 'node:assert/strict'
import { applyRow, dropRow, inOrder } from '../../js/lib/state.js'
import { createLoader } from '../../js/lib/loader.js'
import { currentWeek } from '../../js/lib/schedule.js'
import { WEEKS } from '../../js/lib/seed.js'

const data = {
  settings: { id: 1, team_name: 'A' }, weeks: [{ no: 2 }, { no: 1 }], stages: [{ key: 'b', sort: 2 }, { key: 'a', sort: 1 }],
  members: [{ id: 'm2', sort: 2 }, { id: 'm1', sort: 1 }], tasks: [{ id: 't', title: 'x', assignee_id: 'm1' }],
}

test('저장된 행을 끼워 넣고 원본은 바꾸지 않는다', () => {
  assert.equal(applyRow(data, 'tasks', { id: 't', title: 'y' }).tasks[0].title, 'y')
  assert.equal(applyRow(data, 'tasks', { id: 'n' }).tasks.length, 2)
  assert.equal(applyRow(data, 'weeks', { no: 1, submitted: true }).weeks.find((w) => w.no === 1).submitted, true)
  assert.equal(applyRow(data, 'settings', { id: 1, team_name: 'B' }).settings.team_name, 'B')
  assert.equal(data.tasks[0].title, 'x')
})

test('조원을 빼면 할 일의 담당자도 비운다', () => {
  const next = dropRow(data, 'members', 'm1')
  assert.deepEqual([next.members.length, next.tasks[0].assignee_id], [1, null])
})

test('저장소가 준 순서와 상관없이 정렬한다', () => {
  const next = inOrder(data)
  assert.deepEqual([next.weeks[0].no, next.stages[0].key, next.members[0].id], [1, 'a', 'm1'])
})

test('읽는 중의 요청은 모아서 한 번만 더 읽는다', async () => {
  let calls = 0
  const loader = createLoader({ load: async () => { calls += 1 }, onData: () => {}, onError: () => {} })
  await Promise.all([loader.refresh(), loader.refresh(), loader.refresh()])
  assert.equal(calls, 2)
  loader.stop()
})

test('실패하면 다시 읽고, 멈추면 결과를 버린다', async () => {
  let calls = 0
  const seen = []
  const load = async () => { calls += 1; if (calls === 1) throw new Error('x'); return calls }
  const loader = createLoader({ load, onData: (v) => seen.push(v), onError: () => {}, retryMs: [5] })
  await loader.refresh()
  await new Promise((resolve) => setTimeout(resolve, 40))
  assert.deepEqual(seen, [2])
  const late = loader.refresh()
  loader.stop()
  await late
  assert.deepEqual(seen, [2])
})

test('미룬 마감이 남아 있으면 그 주차를 계속 보여준다', () => {
  const weeks = (over) => WEEKS.map((w) => (w.no === 2 ? { ...w, due_date: '2027-01-10', ...over } : w))
  assert.equal(currentWeek(weeks({}), '2027-01-09').no, 2)
  assert.equal(currentWeek(weeks({ submitted: true }), '2027-01-09').no, 3)
})

test('순서가 같은 조원은 읽을 때마다 자리가 바뀌지 않는다', () => {
  const ids = (members) => inOrder({ ...data, members }).members.map((m) => m.id)
  assert.deepEqual(ids([{ id: 'b', sort: 1 }, { id: 'a', sort: 1 }]), ids([{ id: 'a', sort: 1 }, { id: 'b', sort: 1 }]))
})
