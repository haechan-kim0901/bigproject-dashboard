import { daysUntil } from './schedule.js'

export const NONE = 'none' // 담당자나 분야가 없는 일

export const STATUSES = [
  { key: 'todo', label: '예정' },
  { key: 'doing', label: '진행 중' },
  { key: 'done', label: '완료' },
]

const TITLE_MAX = 200
const NO_DUE_DATE = '9999-12-31'

const byDueDate = (a, b) =>
  (a.due_date ?? NO_DUE_DATE).localeCompare(b.due_date ?? NO_DUE_DATE) ||
  String(a.created_at).localeCompare(String(b.created_at))

const byLatestDone = (a, b) => String(b.completed_at ?? '').localeCompare(String(a.completed_at ?? ''))

export const groupByStatus = (tasks) =>
  Object.fromEntries(STATUSES.map(({ key }) =>
    [key, tasks.filter((task) => task.status === key).sort(key === 'done' ? byLatestDone : byDueDate)]))

export const openTasks = (tasks) => tasks.filter((task) => task.status !== 'done').sort(byDueDate)

export const isLate = (task, today) => task.status !== 'done' && Boolean(task.due_date) && task.due_date < today

export const blockedTasks = (tasks) => tasks.filter((task) => task.blocked && task.status !== 'done')

const matches = (value, wanted) => !wanted || (wanted === NONE ? !value : value === wanted)

export const filterTasks = (tasks, { person, field }) =>
  tasks.filter((task) => matches(task.assignee_id, person) && matches(task.field, field))

const isNow = (task, today) => task.status === 'doing' || (Boolean(task.due_date) && daysUntil(task.due_date, today) <= 1)

const summaryOf = (member, tasks, today) => {
  const open = openTasks(filterTasks(tasks, { person: member?.id ?? NONE }))
  const count = (test) => open.filter(test).length
  return {
    member,
    todo: count((task) => task.status === 'todo'),
    doing: count((task) => task.status === 'doing'),
    blocked: count((task) => task.blocked),
    late: count((task) => isLate(task, today)),
    now: open.filter((task) => isNow(task, today)),
  }
}

export const memberSummary = (members, tasks, today) => {
  const unassigned = summaryOf(null, tasks, today)
  const rows = members.map((member) => summaryOf(member, tasks, today))
  return unassigned.todo + unassigned.doing ? [...rows, unassigned] : rows
}

export const validateTask = (input) => {
  const title = (input.title ?? '').trim()
  if (!title) return { ok: false, message: '할 일을 입력해 주세요.' }
  if (title.length > TITLE_MAX) return { ok: false, message: `할 일은 ${TITLE_MAX}자까지 입력할 수 있어요.` }
  return {
    ok: true,
    value: {
      title,
      assignee_id: input.assignee_id || null,
      due_date: input.due_date || null,
      field: input.field || null,
    },
  }
}

export const statusPatch = (status, now) => ({ status, completed_at: status === 'done' ? now.toISOString() : null })
