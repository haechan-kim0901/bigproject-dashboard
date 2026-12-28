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

export const groupByStatus = (tasks) =>
  Object.fromEntries(STATUSES.map(({ key }) => [key, tasks.filter((task) => task.status === key).sort(byDueDate)]))

export const blockedTasks = (tasks) => tasks.filter((task) => task.blocked && task.status !== 'done')

export const filterMine = (tasks, memberId) => tasks.filter((task) => task.assignee_id === memberId)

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
