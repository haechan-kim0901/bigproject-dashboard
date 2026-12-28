import { test } from 'node:test'
import assert from 'node:assert/strict'
import { draftEntry, leftOut, scrumTable } from '../../js/lib/scrum.js'
import { WEEKS } from '../../js/lib/seed.js'

const field = '데이터 수집 및 분석'
const empty = { week_no: 2, field, done_text: '', next_text: '', issue_text: '' }
const tasks = [
  { title: '자료 조사', field, status: 'done', completed_at: '2026-12-31T05:00:00Z' },
  { title: '지표 정리', field, status: 'todo', blocked: false },
  { title: '데이터 확보', field, status: 'doing', blocked: true, blocked_reason: '기관 답변 대기' },
]
const draft = (over = {}) => draftEntry({ entry: empty, tasks, week: WEEKS[1], prevWeek: WEEKS[0], ...over })

test('분야별 초안', () => {
  assert.deepEqual(draft(), { next_text: '- 지표 정리', issue_text: '- 데이터 확보: 기관 답변 대기' }) // 지난주 완료는 제외
  assert.equal(draft({ week: WEEKS[0], prevWeek: null }).done_text, '- 자료 조사')
})

test('완료한 날은 한국 날짜로 센다', () => {
  const done = (completed_at) => [{ ...tasks[0], completed_at }]
  assert.equal('done_text' in draft({ tasks: done('2026-12-31T14:59:00Z') }), false)
  assert.equal(draft({ tasks: done('2026-12-31T15:00:00Z') }).done_text, '- 자료 조사')
  assert.equal(draft({ tasks: done('2027-01-08T14:59:00Z') }).done_text, '- 자료 조사')
  assert.equal('done_text' in draft({ tasks: done('2027-01-08T15:00:00Z') }), false)
})

test('이미 적은 칸은 덮어쓰지 않는다', () => {
  assert.equal('next_text' in draft({ entry: { ...empty, next_text: '직접 씀' } }), false)
})

test('8주차에는 이슈 칸이 없다', () => {
  const last = { ...empty, week_no: 8, field: '발표회 준비' }
  const patch = draftEntry({ entry: last, tasks: [{ ...tasks[2], field: '발표회 준비' }], week: WEEKS[7], prevWeek: WEEKS[6] })
  assert.deepEqual(patch, { next_text: '- 데이터 확보: 기관 답변 대기' })
  assert.equal(scrumTable([last], 8).html.includes('이슈사항'), false)
})

test('분야가 맞지 않아 빠지는 할 일을 센다', () => {
  const others = [{ title: 'a', field: null, status: 'todo' }, { title: 'b', field: null, status: 'done', completed_at: '2026-12-28T05:00:00Z' }]
  assert.deepEqual(leftOut({ entries: [empty], tasks: [...tasks, ...others], week: WEEKS[1], prevWeek: WEEKS[0] }).map((t) => t.title), ['a'])
})

test('표는 글자를 escape한다', () => {
  assert.ok(scrumTable([{ ...empty, done_text: '<b>x</b>' }], 2).html.includes('&lt;b&gt;x&lt;/b&gt;'))
})

test('표는 워크시트의 열과 분야 이름을 쓰고 줄바꿈을 지킨다', () => {
  const { html, text } = scrumTable([{ ...empty, field: '시각화·인프라', done_text: '- "가"\n- 나' }], 2)
  assert.equal(text, '분야\t이번 주 한 일\t차주 계획\t이슈사항\n시각화, 인프라\t"- ""가""\n- 나"\t\t')
  assert.ok(html.includes('- 가'.replace('가', '&quot;가&quot;') + '<br>- 나'))
})
