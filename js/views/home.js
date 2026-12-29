import { h } from '../lib/dom.js'
import { currentWeek, deadlineLabel, dueText, dueWord, shortDate, todayInSeoul } from '../lib/schedule.js'
import { filterTasks, groupByStatus, isLate, memberSummary, openTasks, STATUSES, statusPatch, urgentTasks } from '../lib/tasks.js'
import { showTasks } from './tasks.js'
import { deliverableList, memberName, NO_ASSIGNEE } from './shared.js'

const URGENT_SHOWN = 8
const NOW_SHOWN = 3

const progress = (weeks, current) => h('ol', { class: 'progress' }, weeks.map((week) => h('li', {
  class: week.submitted ? 'submitted' : null,
  'aria-current': week.no === current.no ? 'step' : null,
  'aria-label': `${week.no}주차 ${shortDate(week.due_date)} 마감, ${week.submitted ? '제출 완료' : '제출 전'}`,
}, h('b', null, String(week.no)), h('small', null, shortDate(week.due_date)))))

const due = (task, today) => task.due_date
  && h('small', { class: isLate(task, today) ? 'late' : null }, dueWord(task.due_date, today))

const finishBox = (task, { save, store }) => h('input', {
  type: 'checkbox', 'data-focus': `finish-${task.id}`, 'aria-label': `${task.title} 완료`,
  onchange: () => save(() => store.update('tasks', task.id, statusPatch('done', new Date())), { message: '완료로 옮겼어요.' }),
})

// 다른 조원의 일을 실수로 끝내지 않게, 완료 칸은 내 일에만 둔다.
const urgentItem = ({ task, kind, label }, today, context) => h('li', null,
  h('span', { class: `tag ${kind}` }, label), ' ',
  h('div', null,
    h('b', null, task.title), ' ',
    kind === 'blocked' && h('p', null, task.blocked_reason || '이유를 아직 적지 않았어요.'), ' ',
    h('small', null, memberName(context.data.members, task.assignee_id), task.due_date && kind !== 'today' && [' · ', due(task, today)])),
  task.assignee_id === context.me.id && finishBox(task, context))

const urgentList = (today, context) => {
  const urgent = urgentTasks(context.data.tasks, today)
  if (!urgent.length) return h('p', { class: 'muted' }, '급한 일이 없어요. ', h('a', { href: '#tasks', onclick: () => showTasks() }, '할 일 보기'))
  const hidden = urgent.length - URGENT_SHOWN
  return [
    h('ul', { class: 'urgent' }, urgent.slice(0, URGENT_SHOWN).map((item) => urgentItem(item, today, context))),
    hidden > 0 && h('a', { href: '#tasks', onclick: () => showTasks({ state: 'urgent' }) }, `${hidden}개 더 보기`),
  ]
}

const tile = ({ label, value, note, alert, href, onclick }) => h('a', { href, onclick, class: alert ? 'tile alert' : 'tile' },
  h('span', null, label), ' ', h('b', null, String(value)), ' ', h('small', null, note))

const tiles = ({ data, me }, week, today) => {
  const count = (filter) => openTasks(filterTasks(data.tasks, filter, today)).length
  const toTasks = (filter) => ({ href: '#tasks', onclick: () => showTasks(filter) })
  const items = data.deliverables.filter((item) => item.week_no === week.no)
  const late = count({ state: 'late' })
  const blocked = count({ state: 'blocked' })
  return h('section', { class: 'tiles', 'aria-label': '한눈에 보기' },
    tile({ label: '내 할 일', value: count({ person: me.id }), note: '남은 일', ...toTasks({ person: me.id }) }),
    tile({ label: '기한 지남', value: late, note: '조 전체', alert: late > 0, ...toTasks({ state: 'late' }) }),
    tile({ label: '막힌 일', value: blocked, note: '조 전체', alert: blocked > 0, ...toTasks({ state: 'blocked' }) }),
    tile({ label: '산출물', value: `${items.filter((item) => item.done).length}/${items.length}`, note: '이번 주', href: '#schedule' }))
}

const person = ({ member, todo, doing, blocked, late, now }, today) => {
  const name = member?.name ?? NO_ASSIGNEE
  const alerts = [blocked && `막힘 ${blocked}`, late && `기한 지남 ${late}`].filter(Boolean).join(' · ')
  const more = now.length - NOW_SHOWN
  return h('li', { 'aria-label': name },
    h('p', null, h('b', null, name), ' ', member?.role && h('small', null, member.role)),
    h('p', { class: 'muted' }, `진행 중 ${doing} · 예정 ${todo}`, alerts && h('span', { class: 'late' }, ` · ${alerts}`)),
    now.length > 0 && h('ul', null, now.slice(0, NOW_SHOWN).map((task) => h('li', null, task.title, ' ', due(task, today)))),
    more > 0 && h('small', null, `그 밖에 ${more}개`))
}

const card = (id, title, ...content) => h('section', { 'aria-labelledby': id }, h('h2', { id }, title), ...content.flat())

export const render = (root, context) => {
  const { data, now, save, store } = context
  const today = todayInSeoul(now)
  const week = currentWeek(data.weeks, today)
  const stage = data.stages.find((item) => item.key === week.stage_key)
  const label = deadlineLabel(week, now)
  const groups = groupByStatus(data.tasks)
  const submitted = data.weeks.filter((item) => item.submitted).length

  root.replaceChildren(
    h('section', { class: 'now' },
      h('div', null,
        h('h1', null, `${week.no}주차 · ${stage.title}`),
        h('p', null, '제출 마감 ', h('b', null, dueText(week)))),
      h('p', { class: label === '마감 지남' ? 'dday late' : 'dday' }, label)),
    tiles(context, week, today),
    h('div', { class: 'cards' },
      card('h-urgent', '지금 챙길 일', urgentList(today, context)),
      card('h-deliverables', '이번 주 산출물', deliverableList({ data, weekNo: week.no, save, store }))),
    h('section', { 'aria-labelledby': 'h-weeks' },
      h('div', { class: 'section-head' }, h('h2', { id: 'h-weeks' }, '8주 일정'), h('p', { class: 'muted' }, `8주 중 ${submitted}주 제출`)),
      progress(data.weeks, week)),
    h('section', { 'aria-labelledby': 'h-people' },
      h('div', { class: 'section-head' },
        h('h2', { id: 'h-people' }, '조원별 현황'),
        h('p', { class: 'counts' }, STATUSES.map(({ key, label: name }) =>
          h('a', { href: '#tasks', onclick: () => showTasks() }, `${name} `, h('b', null, String(groups[key].length)))))),
      h('ul', { class: 'people' }, memberSummary(data.members, data.tasks, today).map((item) => person(item, today)))))
}
