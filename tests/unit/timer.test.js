import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  addTime, back, clockText, finish, lateText, next, parseTimer, pause, resume, startRun, statusOf, stepsOf, DEFAULT_TIMER,
} from '../../js/lib/timer.js'

const MIN = 60_000
const steps = [{ title: '가', ms: 10 * MIN }, { title: '나', ms: 5 * MIN }]
const run = () => startRun(steps, 0)

test('남은 시간은 올림, 넘긴 시간은 내림으로 보여준다', () => {
  assert.equal(clockText(10 * MIN), '10:00')
  assert.equal(clockText(59_001), '01:00')
  assert.equal(clockText(0), '00:00')
  assert.equal(clockText(-80_500), '+01:20')
  assert.equal(clockText(180 * MIN), '180:00')
})

test('시작 시각에서 남은 시간을 계산하고 1분 남으면 알린다', () => {
  assert.deepEqual(statusOf(run(), 3 * MIN), { left: 7 * MIN, phase: 'ok', late: 0 })
  assert.equal(statusOf(run(), 9 * MIN).phase, 'soon')
  assert.deepEqual(statusOf(run(), 12 * MIN), { left: -2 * MIN, phase: 'over', late: 2 * MIN })
})

test('1분짜리도 시작하자마자 급한 색이 되지는 않는다', () => {
  const short = startRun([{ title: '짧은 일', ms: MIN }], 0)
  assert.equal(statusOf(short, 0).phase, 'ok')
  assert.equal(statusOf(short, 31_000).phase, 'soon')
})

test('멈춘 동안은 시간이 가지 않는다', () => {
  const paused = pause(run(), 2 * MIN)
  assert.equal(statusOf(paused, 60 * MIN).left, 8 * MIN)
  assert.equal(statusOf(resume(paused, 60 * MIN), 61 * MIN).left, 7 * MIN)
  assert.equal(pause(paused, 90 * MIN), paused)
  const going = run()
  assert.equal(resume(going, MIN), going)
})

test('시계가 뒤로 가도 남은 시간이 늘지 않는다', () => {
  assert.equal(statusOf(startRun(steps, 5 * MIN), 0).left, 10 * MIN)
})

test('1분을 더해도 늦은 정도는 처음 계획으로 센다', () => {
  const longer = addTime(run(), MIN)
  assert.equal(statusOf(longer, 10 * MIN).left, MIN)
  assert.equal(statusOf(longer, 11 * MIN).late, MIN)
  assert.equal(steps[0].ms, 10 * MIN)
})

test('다음 안건은 새로 세고 늦거나 빠른 시간을 이어 간다', () => {
  const second = next(run(), 12 * MIN)
  assert.deepEqual(statusOf(second, 13 * MIN), { left: 4 * MIN, phase: 'ok', late: 2 * MIN })
  assert.equal(statusOf(next(run(), 7 * MIN), 8 * MIN).late, -3 * MIN)
  assert.equal(next(second, 14 * MIN).done, true)
})

test('멈춘 채 넘기면 다음 안건도 멈춰 있다', () => {
  assert.equal(statusOf(next(pause(run(), MIN), 2 * MIN), 9 * MIN).left, 5 * MIN)
})

test('잘못 넘긴 안건은 쓴 시간까지 되돌린다', () => {
  const again = back(next(run(), 4 * MIN), 5 * MIN)
  assert.equal(again.index, 0)
  assert.equal(statusOf(again, 6 * MIN).left, 4 * MIN)
  const first = run()
  assert.equal(back(first, MIN), first)
})

test('잘못 끝내면 멈춘 채로 이어 할 수 있다', () => {
  const ended = finish(run(), 4 * MIN)
  assert.deepEqual([ended.done, ended.spent], [true, [4 * MIN]])
  const again = back(ended, 50 * MIN)
  assert.equal(again.done, false)
  assert.equal(statusOf(again, 90 * MIN).left, 6 * MIN)
})

test('늦은 정도를 말로 보여준다', () => {
  assert.equal(lateText(59_000), '예정대로')
  assert.equal(lateText(2 * MIN + 1), '예정보다 2분 늦음')
  assert.equal(lateText(-3 * MIN), '예정보다 3분 빠름')
})

test('안건 시간은 1분부터 180분까지 정수만 받는다', () => {
  const meeting = (minutes) => ({ ...DEFAULT_TIMER, items: [{ id: 'a', title: ' ', minutes }] })
  assert.deepEqual(stepsOf(meeting('3')), [{ title: '안건 1', ms: 3 * MIN }])
  for (const bad of ['', '0', '181', '1.5', '-1', 'abc']) assert.equal(stepsOf(meeting(bad)), null, bad)
  assert.equal(stepsOf({ ...DEFAULT_TIMER, items: [] }), null)
  assert.deepEqual(stepsOf({ ...DEFAULT_TIMER, mode: 'talk', talkMinutes: '15' }), [{ title: '발표 연습', ms: 15 * MIN }])
})

test('저장한 타이머를 되살리고 깨진 내용은 처음 값으로 연다', () => {
  const saved = { ...DEFAULT_TIMER, sound: false, run: next(run(), MIN) }
  assert.deepEqual(parseTimer(JSON.stringify(saved)), saved)
  for (const bad of [null, '{', '[]', '{"items":3}', '{"items":[null]}']) assert.deepEqual(parseTimer(bad), DEFAULT_TIMER, String(bad))
  for (const broken of [{}, { ...run(), index: 9 }, { ...run(), steps: [] }, { ...run(), since: 'x' }, { ...run(), spent: [1] }, { ...run(), done: true }]) {
    assert.equal(parseTimer(JSON.stringify({ ...saved, run: broken })).run, null)
  }
})
