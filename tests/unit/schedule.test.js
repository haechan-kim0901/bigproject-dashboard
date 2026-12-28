import { test } from 'node:test'
import assert from 'node:assert/strict'
import { WEEKS, STAGES, DELIVERABLES, SCRUM_ENTRIES } from '../../js/lib/seed.js'
import { dueWord, currentWeek, deadlineLabel, dueText, todayInSeoul } from '../../js/lib/schedule.js'

const at = (s) => new Date(`${s}+09:00`)

test('주차 사이의 날은 다음 주차', () => {
  assert.equal(currentWeek(WEEKS, '2026-12-31').no, 1)
  assert.equal(currentWeek(WEEKS, '2027-01-01').no, 2)
  assert.equal(currentWeek(WEEKS, '2027-01-09').no, 3)
  assert.equal(currentWeek(WEEKS, '2027-02-08').no, 7)
  assert.equal(currentWeek(WEEKS, '2027-02-24').no, 8)
})

test('마감 문구', () => {
  assert.equal(deadlineLabel(WEEKS[0], at('2026-12-28T09:00:00')), 'D-3')
  assert.equal(deadlineLabel(WEEKS[0], at('2026-12-31T16:59:00')), 'D-DAY')
  assert.equal(deadlineLabel(WEEKS[0], at('2026-12-31T17:01:00')), '마감 지남')
  assert.equal(deadlineLabel(WEEKS[1], at('2027-01-08T23:00:00')), 'D-DAY')
  assert.equal(deadlineLabel(WEEKS[1], at('2027-01-09T00:00:00')), '마감 지남')
})

test('초가 붙은 시각도 같은 마감으로 본다', () => {
  const week = { ...WEEKS[0], due_time: '17:00:00' }
  assert.equal(deadlineLabel(week, at('2026-12-31T17:00:30')), 'D-DAY')
  assert.equal(dueText(week), '12/31 17:00')
  assert.equal(dueText(WEEKS[1]), '1/8')
})

test('한국 날짜 기준', () => {
  assert.equal(todayInSeoul(new Date('2026-12-28T15:30:00Z')), '2026-12-29')
})

test('제출이 끝난 주차는 마감 대신 제출 완료', () => {
  assert.equal(deadlineLabel({ ...WEEKS[0], submitted: true }, at('2026-12-31T18:00:00')), '제출 완료')
})

test('일정 원본', () => {
  assert.deepEqual(WEEKS.map((w) => w.due_date), ['2026-12-31', '2027-01-08', '2027-01-15', '2027-01-22', '2027-01-29', '2027-02-05', '2027-02-12', '2027-02-19'])
  assert.deepEqual(WEEKS.map((w) => w.due_time), ['17:00', null, null, null, null, null, null, null])
  assert.equal(DELIVERABLES.filter((d) => d.week_no === 8).length, 8)
  assert.deepEqual(DELIVERABLES.filter((d) => d.optional).map((d) => [d.week_no, d.title]), [[1, '데이터 정의서']])
  assert.equal(STAGES.length, 4)
  assert.equal(SCRUM_ENTRIES.length, 37)
  assert.equal(new Set([...DELIVERABLES, ...SCRUM_ENTRIES].map((r) => r.id)).size, DELIVERABLES.length + 37)
})

test('기한은 가까우면 말로 알려준다', () => {
  const word = (date) => dueWord(date, '2026-12-31')
  assert.deepEqual(['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02'].map(word), ['12/30 지남', '오늘까지', '내일까지', '1/2까지'])
})
