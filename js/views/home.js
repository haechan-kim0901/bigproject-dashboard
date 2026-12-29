import { donut, lineChart, percent } from '../lib/charts.js'
import { h } from '../lib/dom.js'
import { icon } from '../lib/icons.js'
import { currentWeek, deadlineLabel, dueText, dueWord, shortDate, todayInSeoul } from '../lib/schedule.js'
import { completedByDay, EVERYONE, filterTasks, groupByStatus, isLate, memberSummary, openTasks, statusPatch, urgentTasks } from '../lib/tasks.js'
import { deliverableList, NO_ASSIGNEE, ownerName } from './shared.js'
import { assignTo, showTasks } from './tasks.js'

const URGENT_SHOWN = 8

// 휴대폰에서는 급한 일을 먼저 둔다. 보이는 순서와 읽는 순서를 맞추려고 CSS가 아니라 여기서 바꾼다.
export const PHONE = matchMedia('(max-width: 900px)')

let onlyMine = false // 완료한 일 그래프에서 내 일만 보는지

export const reset = () => { onlyMine = false }

const due = (task, today) => task.due_date
  && h('small', { class: isLate(task, today) ? 'late' : null }, dueWord(task.due_date, today))

const finishBox = (task, { save, store }) => h('input', {
  type: 'checkbox', 'data-focus': `finish-${task.id}`, 'aria-label': `${task.title} 완료`,
  onchange: () => save(() => store.update('tasks', task.id, statusPatch('done', new Date())), { message: '완료로 옮겼어요.' }),
})

// 다른 조원의 일을 실수로 끝내지 않게, 완료 칸은 나 혼자 맡은 일에만 둔다.
const urgentItem = ({ task, kind, label }, today, context) => h('li', null,
  h('span', { class: `tag ${kind}` }, label), ' ',
  h('div', null,
    h('b', null, task.title), ' ',
    kind === 'blocked' && h('p', null, task.blocked_reason || '이유를 아직 적지 않았어요.'), ' ',
    h('small', null, ownerName(context.data.members, task), task.due_date && kind !== 'today' && [' · ', due(task, today)])),
  task.assignee_id === context.me.id && finishBox(task, context))

const urgentList = (today, context) => {
  const urgent = urgentTasks(context.data.tasks, today)
  if (!urgent.length) return h('p', { class: 'muted' }, '급한 일이 없어요. ', h('a', { href: '#tasks', onclick: () => showTasks() }, '할 일 보기'))
  const hidden = urgent.length - URGENT_SHOWN
  return [
    h('ul', { class: 'urgent' }, urgent.slice(0, URGENT_SHOWN).map((item) => urgentItem(item, today, context))),
    hidden > 0 && h('a', { href: '#tasks', 'data-focus': 'urgent-more', onclick: () => showTasks({ state: 'urgent' }) }, `${hidden}개 더 보기`),
  ]
}

const card = ({ id, title, mark, note, action, name = '' }, ...content) => h('section', { class: `card ${name}`, 'aria-labelledby': id },
  h('div', { class: 'card-head' },
    h('div', null, h('h2', { id }, mark && icon(mark), title), note && h('p', { class: 'muted' }, note)),
    action),
  ...content.flat())

const strips = (week, stage, weeks, now) => {
  const label = deadlineLabel(week, now)
  const submitted = weeks.filter((item) => item.submitted).length
  return [
    h('div', { class: 'card strip' },
      h('p', null, h('b', null, '제출 마감'), ' ', h('span', null, dueText(week))),
      h('b', { class: label === '마감 지남' ? 'dday late' : 'dday' }, label)),
    h('div', { class: 'card strip' },
      h('h1', null, `${week.no}주차 · ${stage.title}`),
      h('p', { class: 'muted' }, `8주 중 ${submitted}주 제출`)),
  ]
}

const number = ({ label, count, alert, filter }) => h('a', { 'data-focus': `number-${label}`, class: alert && count > 0 ? 'number alert' : 'number', href: '#tasks', onclick: () => showTasks(filter) },
  h('span', null, label), ' ', h('b', null, `${count}건`))

const tasksCard = ({ data: { tasks }, me }, today) => {
  const groups = groupByStatus(tasks)
  const count = (filter) => openTasks(filterTasks(tasks, filter, today)).length
  const done = groups.done.length
  const mine = { person: me.id }
  return card({
    id: 'h-tasks', title: '할 일', mark: 'tasks', name: 'green', note: `조 전체 ${tasks.length}건`,
    action: h('a', { class: 'text-link', href: '#tasks', 'data-focus': 'my-tasks', onclick: () => showTasks(mine) }, `내 할 일 ${count(mine)}건`),
  }, h('div', { class: 'with-donut' },
    donut({ name: '할 일', done, total: tasks.length, value: `${percent(done, tasks.length)}%`, tone: 'green' }),
    h('div', { class: 'numbers' },
      number({ label: '예정', count: groups.todo.length }),
      number({ label: '진행 중', count: groups.doing.length }),
      number({ label: '막힘', count: count({ state: 'blocked' }), alert: true, filter: { state: 'blocked' } }),
      number({ label: '기한 지남', count: count({ state: 'late' }), alert: true, filter: { state: 'late' } }))))
}

const deliverablesCard = ({ data, save, store }, week) => {
  const items = data.deliverables.filter((item) => item.week_no === week.no)
  const done = items.filter((item) => item.done).length
  return card({ id: 'h-deliverables', title: '이번 주 산출물', mark: 'deliverables', name: 'blue', note: `${week.no}주차 ${items.length}건` },
    h('div', { class: 'with-donut' },
      donut({ name: '산출물', done, total: items.length, value: `${done}/${items.length}`, tone: 'blue' }),
      deliverableList({ data, weekNo: week.no, save, store })))
}

const doneCard = ({ data: { tasks }, me, repaint }, today) => {
  const days = completedByDay(onlyMine ? filterTasks(tasks, { person: me.id }) : tasks, today)
  const choice = (label, mine) => h('button', {
    type: 'button', 'data-focus': mine ? 'done-mine' : 'done-all', 'aria-pressed': String(onlyMine === mine),
    onclick: () => { onlyMine = mine; repaint() },
  }, label)
  return card({
    id: 'h-done', title: '완료한 일', mark: 'chart', name: 'blue', note: `최근 ${days.length}일`,
    action: h('div', { class: 'pills', role: 'group', 'aria-label': '누구 일' }, choice('전체', false), choice('내 일', true)),
  }, days.some(({ count }) => count)
    ? lineChart(`최근 ${days.length}일 동안 완료한 일`, days)
    : h('p', { class: 'muted empty' }, `최근 ${days.length}일 동안 완료한 일이 없어요.`))
}

const nowText = (now) => {
  const [first, ...rest] = now
  return first && h('small', null, first.title, rest.length > 0 && ` 외 ${rest.length}개`)
}

const person = ({ member, everyone, todo, doing, done, blocked, late, now }) => {
  const name = everyone ? EVERYONE : member?.name ?? NO_ASSIGNEE
  const open = todo + doing
  return h('li', { 'aria-label': name },
    h('div', null, h('p', null, h('b', null, name), ' ', member?.role && h('small', null, member.role)), nowText(now)),
    h('p', { class: 'load' },
      blocked > 0 && h('span', { class: 'tag blocked' }, `막힘 ${blocked}`), ' ',
      late > 0 && h('span', { class: 'tag late' }, `지남 ${late}`), ' ',
      open > 0 && h('span', null, '남은 일 ', h('b', null, String(open))), ' ',
      open === 0 && member && h('a', { class: 'text-link', href: '#tasks', 'data-focus': `assign-${member.id}`, 'aria-label': `${name}에게 일 맡기기`, onclick: () => assignTo(member.id) }, '+ 일 맡기기'), ' ',
      done > 0 && h('small', null, `완료 ${done}`)))
}

const weekRow = (week, current, stages) => h('li', { 'aria-current': week.no === current.no ? 'step' : null },
  h('b', null, `${week.no}주차`), ' ',
  h('span', null, stages.find(({ key }) => key === week.stage_key).title), ' ',
  h('span', { class: 'muted' }, week.submitted ? '제출 완료' : shortDate(week.due_date)))

const weeksCard = ({ weeks, stages }, current) =>
  card({ id: 'h-weeks', title: '8주 일정', action: h('a', { class: 'text-link', href: '#schedule', 'data-focus': 'all-weeks' }, '일정 자세히 보기') },
    h('ol', { class: 'rows week-rows' }, [...weeks].sort((a, b) => a.no - b.no).map((week) => weekRow(week, current, stages))))

export const render = (root, context) => {
  const { data, now } = context
  const today = todayInSeoul(now)
  const week = currentWeek(data.weeks, today)
  const stage = data.stages.find((item) => item.key === week.stage_key)
  const urgent = card({ id: 'h-urgent', title: '지금 챙길 일' }, urgentList(today, context))
  const numbers = [tasksCard(context, today), deliverablesCard(context, week), doneCard(context, today)]
  root.replaceChildren(h('div', { class: 'home' },
    strips(week, stage, data.weeks, now),
    PHONE.matches ? [urgent, ...numbers] : [...numbers, urgent],
    card({ id: 'h-people', title: '조원별 현황' },
      h('ul', { class: 'rows people' }, memberSummary(data.members, data.tasks, today).map(person))),
    weeksCard(data, week)))
}
