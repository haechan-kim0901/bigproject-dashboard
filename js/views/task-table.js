import { h } from '../lib/dom.js'
import { todayInSeoul } from '../lib/schedule.js'
import { groupByStatus, sortTasks } from '../lib/tasks.js'
import { memberName } from './shared.js'
import { allDoneButton, blockedText, details, dueLabel, editForm, isEditing, isOpen, moreButton, recentDone, statusSelect } from './task-parts.js'

const COLUMNS = [['title', '할 일'], ['person', '담당자'], ['due', '기한'], ['field', '분야'], ['status', '상태']]
const EMPTY_CELL = '-'

let sort = { key: 'due', desc: false }
let scrollLeft = 0 // 좁은 화면에서 옆으로 밀어 둔 자리

const headCell = ([key, label], { repaint }) => {
  const active = sort.key === key
  const direction = sort.desc ? 'descending' : 'ascending'
  return h('th', { scope: 'col', 'aria-sort': active ? direction : null },
    h('button', {
      type: 'button', class: 'plain', 'data-focus': `sort-${key}`,
      onclick: () => { sort = { key, desc: active && !sort.desc }; repaint() },
    }, label, active && h('span', { 'aria-hidden': 'true' }, sort.desc ? ' ↓' : ' ↑')))
}

const taskRows = (task, context) => {
  const { data, now } = context
  const extra = isEditing(task) ? editForm(task, context) : isOpen(task) && details(task, context)
  return [
    h('tr', { class: task.status === 'done' ? 'done' : null },
      h('th', { scope: 'row' }, h('b', null, task.title), task.blocked && h('p', { class: 'late' }, blockedText(task))),
      h('td', null, memberName(data.members, task.assignee_id)),
      h('td', null, dueLabel(task, todayInSeoul(now)) || EMPTY_CELL),
      h('td', null, task.field ?? EMPTY_CELL),
      h('td', null, statusSelect(task, context)),
      h('td', null, moreButton(task, context))),
    extra && h('tr', { class: 'extra' }, h('td', { colspan: COLUMNS.length + 1 }, h('div', { class: 'extra-body' }, extra))),
  ]
}

const tableBox = () => document.querySelector('.table-box')

export const keepTableScroll = () => {
  const box = tableBox()
  if (box) box.scrollLeft = scrollLeft
}

export const taskTable = (tasks, context) => {
  scrollLeft = tableBox()?.scrollLeft ?? 0 // 아직 화면에 있는 이전 표에서 읽는다.
  const { done } = groupByStatus(tasks)
  const shownDone = new Set(recentDone(done))
  const shown = tasks.filter((task) => task.status !== 'done' || shownDone.has(task))
  return h('div', { class: 'table-view' },
    h('div', { class: 'table-box', role: 'region', 'aria-label': '할 일 표', tabindex: '0', 'data-focus': 'task-table' },
      h('table', { class: 'task-table', 'aria-label': '할 일' },
        h('thead', null, h('tr', null, COLUMNS.map((column) => headCell(column, context)), h('th', { scope: 'col' }, h('span', { class: 'sr-only' }, '자세히')))),
        h('tbody', null, sortTasks(shown, sort, context.data.members).flatMap((task) => taskRows(task, context))))),
    allDoneButton(done, context))
}
