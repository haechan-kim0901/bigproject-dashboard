import { h } from '../lib/dom.js'
import { currentWeek, deadlineLabel, dueText, todayInSeoul } from '../lib/schedule.js'
import { blockedTasks, groupByStatus, STATUSES } from '../lib/tasks.js'
import { deliverableList, memberName } from './shared.js'

const progress = (weeks, current) => h('ol', { class: 'progress', 'aria-label': '8주 진행' },
  weeks.map((week) => h('li', {
    class: week.submitted ? 'submitted' : null,
    'aria-current': week.no === current.no ? 'step' : null,
    'aria-label': `${week.no}주차 ${week.submitted ? '제출 완료' : '제출 전'}`,
  }, String(week.no))))

const blockedItem = (task, members) => h('li', null,
  h('strong', null, task.title),
  h('span', null, task.blocked_reason || '이유를 아직 적지 않았어요.'),
  h('small', null, memberName(members, task.assignee_id)))

export const render = (root, { data, now, save, store }) => {
  const week = currentWeek(data.weeks, todayInSeoul(now))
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
    h('div', { class: 'two' },
      h('section', { 'aria-labelledby': 'h-deliverables' },
        h('h2', { id: 'h-deliverables' }, '이번 주 산출물'),
        deliverableList({ data, weekNo: week.no, save, store })),
      h('section', { 'aria-labelledby': 'h-blocked' },
        h('h2', { id: 'h-blocked' }, '막힌 일'),
        blocked.length
          ? h('ul', { class: 'blocked' }, blocked.map((task) => blockedItem(task, data.members)))
          : h('p', { class: 'muted' }, '막힌 일이 없어요.'))),
    h('section', { 'aria-labelledby': 'h-counts' },
      h('h2', { id: 'h-counts' }, '할 일'),
      h('div', { class: 'counts' }, STATUSES.map(({ key, label: name }) =>
        h('a', { href: '#tasks', class: key }, h('span', null, name), ' ', h('b', null, String(groups[key].length)))))))
}
