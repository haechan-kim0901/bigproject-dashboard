import { field, h, toast } from '../lib/dom.js'
import { currentText, settle, suggest } from '../lib/drafts.js'
import { currentWeek, dueText, todayInSeoul } from '../lib/schedule.js'
import { CELL_MAX, columnsOf, draftEntry, leftOut, scrumRows, scrumTable } from '../lib/scrum.js'
import { FIELDS, FINAL_FIELDS } from '../lib/seed.js'

export const DRAFT_PREFIX = 'scrum-'
const SEPARATOR = ':'
const FIELD_ORDER = [...FIELDS, ...FINAL_FIELDS]

let pickedWeek = null // 직접 고른 주차
let shownWeek = null // 쓰는 도중 날짜가 지나도 주차가 바뀌지 않게 붙잡아 둔다

export const leave = () => { shownWeek = null }
export const reset = () => { pickedWeek = null; shownWeek = null }

const nameOf = (entry, key) => `${entry.id}${SEPARATOR}${key}`
const draftKey = (id, key) => `${DRAFT_PREFIX}${id}-${key}`

// 화면이 아직 다시 그려지지 않았을 수 있어서, 손대지 않은 칸은 최신 내용을 쓴다.
const onScreen = (form, entries, columns) => entries.map((entry) => ({
  ...entry,
  ...Object.fromEntries(columns.map(({ key }) => [key, currentText(form.elements[nameOf(entry, key)], entry[key])])),
}))

const changesOf = (entries, written, columns) => entries
  .map((entry, index) => ({
    id: entry.id,
    patch: Object.fromEntries(columns.map(({ key }) => [key, written[index][key]]).filter(([key, text]) => text !== entry[key])),
  }))
  .filter(({ patch }) => Object.keys(patch).length)

// 하나가 실패해도 나머지 저장이 끝난 뒤에 알린다. 저장된 칸은 쓰던 글에서 바로 뺀다.
const saveChanges = async (root, store, changes) => {
  const results = await Promise.allSettled(changes.map(async ({ id, patch }) => {
    await store.update('scrum_entries', id, patch)
    settle(root, new Map(Object.entries(patch).map(([key, text]) => [draftKey(id, key), text])))
  }))
  const failed = results.find(({ status }) => status === 'rejected')
  if (failed) throw failed.reason
}

const showTable = (rows) => {
  const table = h('table', null, rows.map((row, index) =>
    h('tr', null, row.map((cell) => h(index ? 'td' : 'th', null, cell)))))
  const dialog = h('dialog', { 'aria-label': '표 복사', onclose: () => dialog.remove() },
    h('p', null, '이 브라우저에서는 바로 복사할 수 없어요. 아래에서 선택된 표를 직접 복사해 주세요.'),
    h('div', { class: 'copy-table' }, table),
    h('button', { type: 'button', onclick: () => dialog.close() }, '닫기'))
  document.body.append(dialog)
  dialog.showModal()
  getSelection().selectAllChildren(table)
}

const copyTable = async (entries, weekNo) => {
  const { html, text } = scrumTable(entries, weekNo)
  const blob = (type, content) => new Blob([content], { type })
  try {
    await navigator.clipboard.write([new ClipboardItem({
      'text/html': blob('text/html', html), 'text/plain': blob('text/plain', text),
    })])
  } catch {
    return showTable(scrumRows(entries, weekNo))
  }
  return toast('표를 복사했어요. PPT에 붙여 넣으세요.')
}

const fillFromTasks = (form, { entries, tasks, week, prevWeek, columns }) => {
  const drafts = onScreen(form, entries, columns)
    .flatMap((entry) => Object.entries(draftEntry({ entry, tasks, week, prevWeek })).map(([key, text]) => [nameOf(entry, key), text]))
  drafts.forEach(([name, text]) => suggest(form.elements[name], text))
  const skipped = leftOut({ entries, tasks, week, prevWeek }).length
  toast([
    drafts.length ? '빈칸을 채웠어요. 확인하고 저장해 주세요.' : '새로 채울 내용이 없어요.',
    skipped && `분야가 맞지 않는 할 일 ${skipped}개는 빠졌어요.`,
  ].filter(Boolean).join(' '))
}

const weekPicker = (weeks, week, current, repaint) => h('div', { class: 'week-picker', role: 'group', 'aria-label': '주차 고르기' },
  weeks.map(({ no }) => h('button', {
    type: 'button', 'aria-label': `${no}주차`, 'aria-pressed': String(no === week.no), 'data-focus': `scrum-week-${no}`,
    'aria-current': no === current.no ? 'date' : null,
    onclick: () => { pickedWeek = no; repaint() },
  }, String(no))))

const entryRow = (entry, columns) => h('fieldset', { class: 'scrum-row' },
  h('legend', null, entry.field),
  columns.map(({ key, label }) => field(label, h('textarea', {
    name: nameOf(entry, key), 'data-key': draftKey(entry.id, key), maxlength: CELL_MAX, value: entry[key],
  }))))

export const render = (root, { data, latest, now, repaint, save, store }) => {
  const current = currentWeek(data.weeks, todayInSeoul(now))
  shownWeek = pickedWeek ?? shownWeek ?? current.no
  const week = data.weeks.find(({ no }) => no === shownWeek)
  const prevWeek = data.weeks.find(({ no }) => no === week.no - 1) ?? null
  const columns = columnsOf(week.no)
  const entriesIn = (source) => source.scrum_entries
    .filter((entry) => entry.week_no === week.no)
    .sort((a, b) => FIELD_ORDER.indexOf(a.field) - FIELD_ORDER.indexOf(b.field))

  const onsubmit = (event) => {
    event.preventDefault()
    const target = event.currentTarget
    const entries = entriesIn(latest())
    const changes = changesOf(entries, onScreen(target, entries, columns), columns)
    const cells = changes.flatMap(({ patch }) => Object.values(patch))
    if (!cells.length) return toast('바뀐 내용이 없어요.')
    if (cells.some((text) => text.length > CELL_MAX)) return toast(`한 칸에는 ${CELL_MAX}자까지 쓸 수 있어요.`, true)
    return save(() => saveChanges(root, store, changes), { form: target, message: '저장했어요.' })
  }

  const form = h('form', { class: 'scrum', onsubmit },
    entriesIn(data).map((entry) => entryRow(entry, columns)),
    h('div', { class: 'actions scrum-actions' },
      h('button', { class: 'primary', 'data-focus': 'scrum-save' }, '저장'),
      h('button', { type: 'button', 'data-focus': 'scrum-fill', onclick: () => fillFromTasks(form, { entries: entriesIn(latest()), tasks: latest().tasks, week, prevWeek, columns }) }, '할 일에서 불러오기'),
      h('button', { type: 'button', 'data-focus': 'scrum-copy', onclick: () => copyTable(onScreen(form, entriesIn(latest()), columns), week.no) }, '표 복사')))

  root.replaceChildren(
    h('div', { class: 'page-head' },
      h('h1', null, '주간 스크럼'),
      h('p', { class: 'muted' }, `${week.no}주차 · 제출 마감 ${dueText(week)}`)),
    weekPicker(data.weeks, week, current, repaint),
    form)
}
