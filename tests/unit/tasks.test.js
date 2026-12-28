import { test } from 'node:test'
import assert from 'node:assert/strict'
import { blockedTasks, filterMine, groupByStatus, statusPatch, validateTask } from '../../js/lib/tasks.js'

test('제목만 필수', () => {
  assert.equal(validateTask({ title: '  ' }).message, '할 일을 입력해 주세요.')
  assert.equal(validateTask({ title: 'a'.repeat(201) }).message, '할 일은 200자까지 입력할 수 있어요.')
  assert.deepEqual(validateTask({ title: ' 조사 ', assignee_id: '', due_date: '', field: '' }).value,
    { title: '조사', assignee_id: null, due_date: null, field: null })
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

test('내 것만', () => {
  assert.deepEqual(filterMine([{ id: 1, assignee_id: 'a' }, { id: 2, assignee_id: null }], 'a').map((t) => t.id), [1])
})
