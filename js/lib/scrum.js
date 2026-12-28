import { todayInSeoul } from './schedule.js'

export const CELL_MAX = 5000
const LAST_WEEK = 8

const COLUMNS = [
  { key: 'done_text', label: '이번 주 한 일' },
  { key: 'next_text', label: '차주 계획' },
  { key: 'issue_text', label: '이슈사항' },
]

// 제출용 워크시트에 적힌 이름
const SHEET_NAMES = { '시각화·인프라': '시각화, 인프라', '제안서 작성/PPT 디자인': '제안서 작성/ PPT 디자인' }

const hasIssues = (weekNo) => weekNo !== LAST_WEEK

// 8주차 양식에는 이슈사항 칸이 없다.
export const columnsOf = (weekNo) => (hasIssues(weekNo) ? COLUMNS : COLUMNS.filter(({ key }) => key !== 'issue_text'))

const finishedIn = (task, week, prevWeek) => {
  if (task.status !== 'done' || !task.completed_at) return false
  const day = todayInSeoul(new Date(task.completed_at))
  return day <= week.end_date && (!prevWeek || day > prevWeek.end_date)
}

const titleLine = (task) => `- ${task.title}`
const issueLine = (task) => (task.blocked_reason ? `- ${task.title}: ${task.blocked_reason}` : titleLine(task))

export const draftEntry = ({ entry, tasks, week, prevWeek }) => {
  const mine = tasks.filter((task) => task.field === entry.field)
  const open = mine.filter((task) => task.status !== 'done')
  const blocked = open.filter((task) => task.blocked).map(issueLine)
  const waiting = open.filter((task) => !task.blocked).map(titleLine)
  const separate = hasIssues(entry.week_no)
  const lines = {
    done_text: mine.filter((task) => finishedIn(task, week, prevWeek)).map(titleLine),
    next_text: separate ? waiting : [...waiting, ...blocked],
    issue_text: separate ? blocked : [],
  }
  return Object.fromEntries(Object.entries(lines)
    .filter(([key, items]) => items.length && !entry[key].trim())
    .map(([key, items]) => [key, items.join('\n')]))
}

// 분야가 없거나 이 주차 양식에 없는 분야라서 초안에 들어가지 못하는 할 일
export const leftOut = ({ entries, tasks, week, prevWeek }) => {
  const fields = new Set(entries.map((entry) => entry.field))
  return tasks.filter((task) => !fields.has(task.field) && (task.status !== 'done' || finishedIn(task, week, prevWeek)))
}

export const scrumRows = (entries, weekNo) => {
  const columns = columnsOf(weekNo)
  return [
    ['분야', ...columns.map(({ label }) => label)],
    ...entries.map((entry) => [SHEET_NAMES[entry.field] ?? entry.field, ...columns.map(({ key }) => entry[key])]),
  ]
}

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }
const escapeHtml = (text) => text.replace(/[&<>"]/g, (char) => ESCAPES[char]).replaceAll('\n', '<br>')
const tabCell = (text) => (/[\t\n"]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text)

export const scrumTable = (entries, weekNo) => {
  const rows = scrumRows(entries, weekNo)
  const body = rows.map((row, index) => {
    const tag = index ? 'td' : 'th'
    return `<tr>${row.map((cell) => `<${tag}>${escapeHtml(cell)}</${tag}>`).join('')}</tr>`
  })
  return {
    html: `<table border="1">${body.join('')}</table>`,
    text: rows.map((row) => row.map(tabCell).join('\t')).join('\n'),
  }
}
