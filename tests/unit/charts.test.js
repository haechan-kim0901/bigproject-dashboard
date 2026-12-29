import { test } from 'node:test'
import assert from 'node:assert/strict'
import { axisOf, percent } from '../../js/lib/charts.js'
import { completedByDay } from '../../js/lib/tasks.js'

const done = (completed_at, over = {}) => ({ status: 'done', completed_at, ...over })

test('최근 7일을 오늘까지 차례로 세고 일이 없는 날은 0이다', () => {
  const tasks = [done('2026-12-31T03:00:00Z'), done('2027-01-02T03:00:00Z'), done('2027-01-02T04:00:00Z')]
  assert.deepEqual(completedByDay(tasks, '2027-01-02'), [
    { date: '2026-12-27', count: 0 }, { date: '2026-12-28', count: 0 }, { date: '2026-12-29', count: 0 }, { date: '2026-12-30', count: 0 },
    { date: '2026-12-31', count: 1 }, { date: '2027-01-01', count: 0 }, { date: '2027-01-02', count: 2 },
  ])
})

test('완료한 날은 한국 날짜로 센다', () => {
  const counts = completedByDay([done('2026-12-27T15:00:00Z'), done('2026-12-27T14:59:59Z')], '2026-12-28').slice(-2)
  assert.deepEqual(counts, [{ date: '2026-12-27', count: 1 }, { date: '2026-12-28', count: 1 }])
})

test('끝나지 않은 일, 완료 시각이 없는 일, 7일이 지난 일은 세지 않는다', () => {
  const tasks = [done(null), { status: 'doing', completed_at: null }, done('2026-12-20T03:00:00Z')]
  assert.equal(completedByDay(tasks, '2026-12-28').reduce((sum, { count }) => sum + count, 0), 0)
})

test('완료율은 다 끝나기 전에 100%가 되지 않고 빈 목록은 0%다', () => {
  assert.equal(percent(5, 12), 41)
  assert.equal(percent(199, 200), 99)
  assert.equal(percent(29, 50), 58) // 소수 계산 때문에 57이 되면 안 된다.
  assert.equal(percent(3, 3), 100)
  assert.equal(percent(0, 0), 0)
})

test('세로축은 정수 눈금이고 가장 큰 값을 담는다', () => {
  assert.deepEqual(axisOf([0, 1, 0]), [3, 2, 1, 0])
  assert.deepEqual(axisOf([4]), [6, 4, 2, 0])
  assert.deepEqual(axisOf([]), [3, 2, 1, 0])
})
