import { h } from '../lib/dom.js'
import { currentWeek, deadlineLabel, dueText, dueWord, todayInSeoul } from '../lib/schedule.js'
import { blockedTasks, filterTasks, groupByStatus, isLate, memberSummary, openTasks, STATUSES, statusPatch } from '../lib/tasks.js'
import { showTasks } from './tasks.js'
import { deliverableList, memberName, NO_ASSIGNEE } from './shared.js'

const MINE_SHOWN = 6
const NOW_SHOWN = 3

const progress = (weeks, current) => h('ol', { class: 'progress', 'aria-label': '8주 진행' },
  weeks.map((week) => h('li', {
    class: week.submitted ? 'submitted' : null,
    'aria-current': week.no === current.no ? 'step' : null,
    'aria-label': `${week.no}주차 ${week.submitted ? '제출 완료' : '제출 전'}`,
  }, String(week.no))))

const due = (task, today) => task.due_date
  && h('small', { class: isLate(task, today) ? 'late' : null }, dueWord(task.due_date, today))

const myItem = (task, today, { save, store }) => h('li', null, h('label', { class: 'check' },
  h('input', {
    type: 'checkbox', 'data-focus': `finish-${task.id}`,
    onchange: () => save(() => store.update('tasks', task.id, statusPatch('done', new Date())), { message: '완료로 옮겼어요.' }),
  }),
  h('span', null, task.title), ' ',
  due(task, today)))

const myTasks = (today, context) => {
  const mine = openTasks(filterTasks(context.data.tasks, { person: context.me.id }))
  if (!mine.length) return h('p', { class: 'muted' }, '맡은 일이 없어요. ', h('a', { href: '#tasks' }, '맡을 일 추가하기'))
  const hidden = mine.length - MINE_SHOWN
  return [
    h('ul', { class: 'mine' }, mine.slice(0, MINE_SHOWN).map((task) => myItem(task, today, context))),
    hidden > 0 && h('a', { href: '#tasks', onclick: () => showTasks({ person: context.me.id }) }, `${hidden}개 더 보기`),
  ]
}

const blockedItem = (task, members) => h('li', null,
  h('strong', null, task.title),
  h('span', null, task.blocked_reason || '이유를 아직 적지 않았어요.'),
  h('small', null, memberName(members, task.assignee_id)))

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
  const blocked = blockedTasks(data.tasks)
  const groups = groupByStatus(data.tasks)
  const submitted = data.weeks.filter((item) => item.submitted).length

  root.replaceChildren(
    h('section', { class: 'now' },
      h('div', null,
        h('h1', null, `${week.no}주차 · ${stage.title}`),
        h('p', null, '제출 마감 ', h('b', null, dueText(week)))),
      h('p', { class: label === '마감 지남' ? 'dday late' : 'dday' }, label),
      progress(data.weeks, week),
      h('p', { class: 'muted' }, `8주 중 ${submitted}주 제출`)),
    h('div', { class: 'cards' },
      card('h-mine', '내 할 일', myTasks(today, context)),
      card('h-blocked', '막힌 일', blocked.length
        ? h('ul', { class: 'blocked' }, blocked.map((task) => blockedItem(task, data.members)))
        : h('p', { class: 'muted' }, '막힌 일이 없어요.')),
      card('h-deliverables', '이번 주 산출물', deliverableList({ data, weekNo: week.no, save, store }))),
    h('section', { 'aria-labelledby': 'h-people' },
      h('div', { class: 'section-head' },
        h('h2', { id: 'h-people' }, '조원별 현황'),
        h('p', { class: 'counts' }, STATUSES.map(({ key, label: name }) =>
          h('a', { href: '#tasks', onclick: () => showTasks() }, `${name} `, h('b', null, String(groups[key].length)))))),
      h('ul', { class: 'people' }, memberSummary(data.members, data.tasks, today).map((item) => person(item, today)))))
}
