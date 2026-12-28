import { field, h, select, toast } from '../lib/dom.js'
import { changedNames, formValues, pick } from '../lib/drafts.js'
import { currentWeek, dueText, shortDate, shortTime, todayInSeoul } from '../lib/schedule.js'
import { deliverableList } from './shared.js'

const REVIEW_OPTIONS = [['before', '요청 전'], ['reviewing', '심의 중'], ['revise', '보완'], ['approved', '승인']]

// null이면 아직 고르지 않은 것이므로 이번 주차만 펼친다.
let openWeeks = null

const validateWeek = ({ start_date, end_date, due_date, due_time, coaching_note }) => {
  if (!due_date) return { ok: false, message: '마감일을 입력해 주세요.' }
  if (!start_date || !end_date) return { ok: false, message: '시작일과 종료일을 입력해 주세요.' }
  if (start_date > end_date) return { ok: false, message: '종료일이 시작일보다 빨라요.' }
  return { ok: true, value: { start_date, end_date, due_date, due_time: due_time || null, coaching_note: coaching_note.trim() } }
}

const stageSelect = (stage, { save, store }) => field(`${stage.title}`, select({
  'aria-label': `${stage.title} 상태`, 'data-focus': `stage-${stage.key}`, value: stage.review_status,
  onchange: (event) => {
    const review_status = event.currentTarget.value
    save(() => store.update('stages', stage.key, { review_status }))
  },
}, REVIEW_OPTIONS))

const dateField = (label, name, week, type = 'date') => field(label, h('input', {
  type, name, 'data-key': `week-${week.no}-${name}`,
  value: type === 'time' ? shortTime(week[name]) : week[name],
}))

const weekForm = (week, { save, store }) => {
  const onsubmit = (event) => {
    event.preventDefault()
    const form = event.currentTarget
    const result = validateWeek(formValues(form))
    if (!result.ok) return toast(result.message, true)
    const patch = pick(result.value, changedNames(form))
    if (!Object.keys(patch).length) return toast('바뀐 내용이 없어요.')
    return save(() => store.update('weeks', week.no, patch), { form, message: '저장했어요.' })
  }
  return h('form', { class: 'week-form', onsubmit },
    h('div', { class: 'dates' },
      dateField('시작일', 'start_date', week), dateField('종료일', 'end_date', week),
      dateField('마감일', 'due_date', week), dateField('마감 시각', 'due_time', week, 'time')),
    field('코칭 메모', h('textarea', { name: 'coaching_note', maxlength: 2000, 'data-key': `week-${week.no}-note`, value: week.coaching_note })),
    h('div', { class: 'actions' }, h('button', null, '저장')))
}

const weekItem = (week, current, context) => {
  const { data, save, store } = context
  const stage = data.stages.find((item) => item.key === week.stage_key)
  const items = data.deliverables.filter((item) => item.week_no === week.no)
  const done = items.filter((item) => item.done).length
  return h('details', {
    class: 'week', 'aria-label': `${week.no}주차`, 'aria-current': week.no === current.no ? 'true' : null,
    open: openWeeks.has(week.no),
    ontoggle: (event) => {
      openWeeks = event.currentTarget.open
        ? new Set([...openWeeks, week.no])
        : new Set([...openWeeks].filter((no) => no !== week.no))
    },
  },
  h('summary', null,
    h('span', { class: 'week-no' }, `${week.no}주차`),
    h('span', null, `${shortDate(week.start_date)}~${shortDate(week.end_date)}`),
    h('span', null, stage.title),
    h('span', { class: 'muted' }, week.submitted ? '제출 완료' : `마감 ${dueText(week)} · 산출물 ${done}/${items.length}`)),
  h('div', { class: 'week-body' },
    h('div', null,
      deliverableList({ data, weekNo: week.no, save, store }),
      h('label', { class: 'check' },
        h('input', {
          type: 'checkbox', checked: week.submitted, 'data-focus': `submitted-${week.no}`,
          onchange: (event) => {
            const submitted = event.currentTarget.checked
            save(() => store.update('weeks', week.no, { submitted }))
          },
        }),
        h('b', null, '제출함'))),
    weekForm(week, context)))
}

export const render = (root, context) => {
  const { data, now } = context
  const current = currentWeek(data.weeks, todayInSeoul(now))
  openWeeks ??= new Set([current.no])
  const byOrder = (key) => (a, b) => a[key] - b[key]
  root.replaceChildren(
    h('h1', null, '일정'),
    h('section', { 'aria-labelledby': 'h-stages' },
      h('h2', { id: 'h-stages' }, '심의 상태'),
      h('div', { class: 'stages' }, [...data.stages].sort(byOrder('sort')).map((stage) => stageSelect(stage, context)))),
    h('section', { 'aria-labelledby': 'h-weeks' },
      h('h2', { id: 'h-weeks' }, '주차별 일정'),
      h('div', { class: 'weeks' }, [...data.weeks].sort(byOrder('no')).map((week) => weekItem(week, current, context)))))
}
