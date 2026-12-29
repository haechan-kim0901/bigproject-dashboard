import { addDays, daysUntil, todayInSeoul } from './schedule.js'

export const NONE = 'none' // 담당자나 분야가 없는 일
export const ALL_MEMBERS = 'all' // 담당자가 전원인 일
export const EVERYONE = '전원'

// 담당자 칸의 값: 조원의 id, 전원, 또는 없음(null)
export const ownerOf = (task) => (task.for_all ? ALL_MEMBERS : task.assignee_id)

export const STATUSES = [
  { key: 'todo', label: '예정' },
  { key: 'doing', label: '진행 중' },
  { key: 'done', label: '완료' },
]

const TITLE_MAX = 200
const CHART_DAYS = 7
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

// 급한 까닭. 여러 가지면 앞의 것을 보여준다.
export const URGENT = [
  { kind: 'blocked', label: '막힘', test: (task) => task.blocked },
  { kind: 'late', label: '기한 지남', test: isLate },
  { kind: 'today', label: '오늘까지', test: (task, today) => task.due_date === today },
]
const urgentRank = (task, today) => (task.status === 'done' ? -1 : URGENT.findIndex(({ test }) => test(task, today)))

export const urgentTasks = (tasks, today) => openTasks(tasks)
  .map((task) => ({ task, rank: urgentRank(task, today) }))
  .filter(({ rank }) => rank >= 0)
  .sort((a, b) => a.rank - b.rank)
  .map(({ task, rank }) => ({ task, kind: URGENT[rank].kind, label: URGENT[rank].label }))

export const STATES = [
  { key: 'urgent', label: '급한 일', test: (task, today) => urgentRank(task, today) >= 0 },
  { key: 'blocked', label: '막힌 일', test: (task) => Boolean(blockedTasks([task]).length) },
  { key: 'late', label: '기한 지난 일', test: isLate },
]
const inState = (task, state, today) => !state || STATES.find(({ key }) => key === state).test(task, today)

const matches = (value, wanted) => !wanted || (wanted === NONE ? !value : value === wanted)

// 전원의 일은 누구를 골라도 그 사람의 일에 들어간다.
const isFor = (task, person) => matches(ownerOf(task), person) || (task.for_all && person !== NONE)

export const filterTasks = (tasks, { person, field, state }, today) =>
  tasks.filter((task) => isFor(task, person) && matches(task.field, field) && inState(task, state, today))

const SORT_VALUE = {
  title: (task) => task.title,
  person: (task, names) => names.get(ownerOf(task)),
  due: (task) => task.due_date,
  field: (task) => task.field,
  status: (task) => String(STATUSES.findIndex(({ key }) => key === task.status)),
}

// 끝난 일과 빈칸은 뒤집어 정렬해도 뒤에 둔다.
export const sortTasks = (tasks, { key, desc }, members) => {
  const names = new Map([[ALL_MEMBERS, EVERYONE], ...members.map(({ id, name }) => [id, name])])
  const valueOf = (task) => SORT_VALUE[key](task, names) ?? ''
  const isDone = (task) => Number(task.status === 'done')
  const byValue = (a, b) => Number(!a) - Number(!b) || a.localeCompare(b, 'ko') * (desc ? -1 : 1)
  return [...tasks].sort((a, b) => isDone(a) - isDone(b) || byValue(valueOf(a), valueOf(b)) || byDueDate(a, b))
}

// 오늘까지 7일 동안 날마다 끝낸 일의 수
export const completedByDay = (tasks, today) => {
  const days = tasks.filter((task) => task.status === 'done' && task.completed_at).map((task) => todayInSeoul(new Date(task.completed_at)))
  return Array.from({ length: CHART_DAYS }, (_, index) => addDays(today, index + 1 - CHART_DAYS))
    .map((date) => ({ date, count: days.filter((day) => day === date).length }))
}

const isNow = (task, today) => task.status === 'doing' || (Boolean(task.due_date) && daysUntil(task.due_date, today) <= 1)

const summaryOf = ({ member = null, everyone = false }, tasks, today) => {
  // 전원의 일은 조원마다 더하지 않고 따로 한 줄로 센다.
  const own = tasks.filter((task) => matches(ownerOf(task), everyone ? ALL_MEMBERS : member?.id ?? NONE))
  const open = openTasks(own)
  const count = (test) => open.filter(test).length
  return {
    member,
    everyone,
    done: own.length - open.length,
    todo: count((task) => task.status === 'todo'),
    doing: count((task) => task.status === 'doing'),
    blocked: count((task) => task.blocked),
    late: count((task) => isLate(task, today)),
    now: open.filter((task) => isNow(task, today)),
  }
}

export const memberSummary = (members, tasks, today) => {
  const extra = [{ everyone: true }, {}].map((owner) => summaryOf(owner, tasks, today)).filter(({ todo, doing }) => todo + doing)
  return [...members.map((member) => summaryOf({ member }, tasks, today)), ...extra]
}

export const validateTask = (input) => {
  const title = (input.title ?? '').trim()
  if (!title) return { ok: false, message: '할 일을 입력해 주세요.' }
  const forAll = input.assignee_id === ALL_MEMBERS
  if (title.length > TITLE_MAX) return { ok: false, message: `할 일은 ${TITLE_MAX}자까지 입력할 수 있어요.` }
  return {
    ok: true,
    value: {
      title,
      assignee_id: forAll ? null : input.assignee_id || null,
      for_all: forAll,
      due_date: input.due_date || null,
      field: input.field || null,
    },
  }
}

export const statusPatch = (status, now) => ({ status, completed_at: status === 'done' ? now.toISOString() : null })
