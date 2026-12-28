import { keyOf } from '../store/keys.js'

const ORDER = { weeks: 'no', stages: 'sort', members: 'sort' }

// 저장소는 순서를 보장하지 않으므로 화면에 쓰기 전에 정렬한다.
const compare = (a, b) => (a < b ? -1 : Number(a > b))

export const inOrder = (data) => ({
  ...data,
  ...Object.fromEntries(Object.entries(ORDER).map(([table, column]) =>
    [table, [...data[table]].sort((a, b) => a[column] - b[column] || compare(a[keyOf(table)], b[keyOf(table)]))])),
})

export const applyRow = (data, table, row) => {
  if (table === 'settings') return { ...data, settings: row }
  const key = keyOf(table)
  const rows = data[table]
  const exists = rows.some((item) => item[key] === row[key])
  return inOrder({ ...data, [table]: exists ? rows.map((item) => (item[key] === row[key] ? row : item)) : [...rows, row] })
}

export const dropRow = (data, table, key) => {
  const next = { ...data, [table]: data[table].filter((item) => item[keyOf(table)] !== key) }
  if (table !== 'members') return next
  return { ...next, tasks: next.tasks.map((task) => (task.assignee_id === key ? { ...task, assignee_id: null } : task)) }
}
