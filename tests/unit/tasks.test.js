import { test } from 'node:test'
import assert from 'node:assert/strict'
import { blockedTasks, filterTasks, groupByStatus, memberSummary, openTasks, sortTasks, statusPatch, urgentTasks, validateTask } from '../../js/lib/tasks.js'

test('제목만 필수', () => {
  assert.equal(validateTask({ title: '  ' }).message, '할 일을 입력해 주세요.')
  assert.equal(validateTask({ title: 'a'.repeat(201) }).message, '할 일은 200자까지 입력할 수 있어요.')
  assert.deepEqual(validateTask({ title: ' 조사 ', assignee_id: '', due_date: '', field: '' }).value,
    { title: '조사', assignee_id: null, for_all: false, due_date: null, field: null })
})

test('완료 시각은 완료일 때만', () => {
  const now = new Date('2026-12-29T01:00:00Z')
  assert.deepEqual(statusPatch('done', now), { status: 'done', completed_at: '2026-12-29T01:00:00.000Z' })
  assert.deepEqual(statusPatch('doing', now), { status: 'doing', completed_at: null })
})

test('완료된 막힌 일은 홈에서 제외', () => {
  const tasks = [{ id: 1, blocked: true, status: 'done' }, { id: 2, blocked: true, status: 'doing' }, { id: 3, blocked: false, status: 'todo' }]
  assert.deepEqual(blockedTasks(tasks).map((t) => t.id), [2])
})

test('상태별로 묶고 기한이 빠른 순서로 놓는다', () => {
  const tasks = [
    { id: 1, status: 'todo', due_date: null, created_at: '1' },
    { id: 2, status: 'todo', due_date: '2027-01-05', created_at: '2' },
    { id: 3, status: 'todo', due_date: '2027-01-04', created_at: '3' },
    { id: 4, status: 'done', due_date: null, created_at: '4' },
  ]
  const groups = groupByStatus(tasks)
  assert.deepEqual(groups.todo.map((t) => t.id), [3, 2, 1])
  assert.deepEqual([groups.doing.length, groups.done.length], [0, 1])
  assert.deepEqual(tasks.map((t) => t.id), [1, 2, 3, 4])
})

test('담당자와 분야로 거른다', () => {
  const tasks = [{ id: 1, assignee_id: 'a', field: '기타' }, { id: 2, assignee_id: null, field: null }, { id: 3, assignee_id: 'b', field: '기타' }]
  const ids = (filter) => filterTasks(tasks, filter).map((t) => t.id)
  assert.deepEqual(ids({}), [1, 2, 3])
  assert.deepEqual(ids({ person: 'a' }), [1])
  assert.deepEqual(ids({ person: 'none' }), [2])
  assert.deepEqual(ids({ field: '기타' }), [1, 3])
  assert.deepEqual(ids({ person: 'b', field: 'none' }), [])
})

test('완료한 일은 최근에 끝낸 순서로 놓는다', () => {
  const tasks = [{ id: 1, status: 'done', completed_at: '2026-12-28T00:00:00Z' }, { id: 2, status: 'done', completed_at: '2026-12-29T00:00:00Z' }]
  assert.deepEqual(groupByStatus(tasks).done.map((t) => t.id), [2, 1])
})

test('조원별 현황', () => {
  const today = '2026-12-28'
  const tasks = [
    { id: 1, assignee_id: 'a', status: 'doing', due_date: null, created_at: '1' },
    { id: 2, assignee_id: 'a', status: 'todo', due_date: '2026-12-27', created_at: '2', blocked: true },
    { id: 3, assignee_id: 'a', status: 'todo', due_date: '2026-12-29', created_at: '3' },
    { id: 4, assignee_id: 'a', status: 'todo', due_date: '2026-12-30', created_at: '4' },
    { id: 5, assignee_id: 'a', status: 'done', due_date: '2026-12-27', created_at: '5' },
  ]
  const [a, b] = memberSummary([{ id: 'a' }, { id: 'b' }], tasks, today)
  assert.deepEqual([a.todo, a.doing, a.blocked, a.late], [3, 1, 1, 1])
  assert.deepEqual(a.now.map((t) => t.id), [2, 3, 1]) // 진행 중이거나 내일까지인 일
  assert.deepEqual([b.todo, b.doing, b.now.length], [0, 0, 0])
  assert.equal(memberSummary([{ id: 'a' }], tasks, today).length, 1)
  const unassigned = memberSummary([], [{ id: 6, assignee_id: null, status: 'todo' }], today)
  assert.deepEqual([unassigned[0].member, unassigned[0].todo], [null, 1])
  assert.deepEqual(openTasks(tasks).map((t) => t.id), [2, 3, 4, 1])
})

test('급한 일은 막힘, 지남, 오늘 순서로 모은다', () => {
  const today = '2026-12-28'
  const tasks = [
    { id: 1, status: 'todo', due_date: today, created_at: '1' },
    { id: 2, status: 'todo', due_date: '2026-12-27', created_at: '2' },
    { id: 3, status: 'doing', due_date: null, created_at: '3', blocked: true },
    { id: 4, status: 'done', due_date: '2026-12-27', created_at: '4', blocked: true },
    { id: 5, status: 'todo', due_date: '2026-12-29', created_at: '5' },
  ]
  assert.deepEqual(urgentTasks(tasks, today).map(({ task, kind }) => [task.id, kind]), [[3, 'blocked'], [2, 'late'], [1, 'today']])
  const ids = (state) => filterTasks(tasks, { state }, today).map((t) => t.id)
  assert.deepEqual([ids('urgent'), ids('blocked'), ids('late')], [[1, 2, 3], [3], [2]])
})

test('표는 고른 열로 정렬하고 빈칸과 끝난 일은 늘 뒤에 둔다', () => {
  const members = [{ id: 'x', name: '나래' }, { id: 'y', name: '가람' }]
  const tasks = [
    { id: 1, title: '다', status: 'todo', assignee_id: 'x', due_date: null, field: '기타', created_at: '1' },
    { id: 2, title: '가', status: 'doing', assignee_id: 'y', due_date: '2026-12-30', field: null, created_at: '2' },
    { id: 3, title: '나', status: 'todo', assignee_id: null, due_date: '2026-12-29', field: '기타', created_at: '3' },
    { id: 4, title: '0', status: 'done', assignee_id: 'y', due_date: '2026-12-01', field: '기타', created_at: '4' },
  ]
  const ids = (key, desc = false) => sortTasks(tasks, { key, desc }, members).map((t) => t.id)
  assert.deepEqual(ids('due'), [3, 2, 1, 4])
  assert.deepEqual(ids('due', true), [2, 3, 1, 4])
  assert.deepEqual(ids('title'), [2, 3, 1, 4])
  assert.deepEqual(ids('person'), [2, 1, 3, 4])
  assert.deepEqual(ids('status', true), [2, 3, 1, 4])
  assert.deepEqual(tasks.map((t) => t.id), [1, 2, 3, 4])
})

test('전원이 맡은 일은 모두의 할 일에 들어가고 담당자 없음과 구분한다', () => {
  const tasks = [
    { id: 1, title: '가', assignee_id: null, for_all: true, status: 'todo', created_at: '1' },
    { id: 2, title: '나', assignee_id: 'a', for_all: false, status: 'todo', created_at: '2' },
    { id: 3, title: '다', assignee_id: null, for_all: false, status: 'todo', created_at: '3' },
  ]
  const ids = (person) => filterTasks(tasks, { person }).map((t) => t.id)
  assert.deepEqual([ids('a'), ids('b'), ids('all'), ids('none')], [[1, 2], [1], [1], [3]])
  // 조원별 현황에서는 전원의 일을 따로 한 줄로 센다.
  const rows = memberSummary([{ id: 'a' }, { id: 'b' }], tasks, '2026-12-28')
  assert.deepEqual(rows.map(({ member, everyone, todo }) => [member?.id ?? null, Boolean(everyone), todo]),
    [['a', false, 1], ['b', false, 0], [null, true, 1], [null, false, 1]])
  assert.deepEqual(sortTasks(tasks, { key: 'person', desc: false }, [{ id: 'a', name: '하늘' }]).map((t) => t.id), [1, 2, 3])
})

test('담당자를 전원으로 고르면 한 사람의 이름은 비운다', () => {
  const owner = (assignee_id) => { const { value } = validateTask({ title: '가', assignee_id }); return [value.assignee_id, value.for_all] }
  assert.deepEqual([owner('all'), owner('a'), owner('')], [[null, true], ['a', false], [null, false]])
})
