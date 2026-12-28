import { field, h, toast } from '../lib/dom.js'
import { changedNames, formValues } from '../lib/drafts.js'
import { currentWeek, dueText, todayInSeoul } from '../lib/schedule.js'
import { CELL_MAX, columnsOf, draftEntry, leftOut, scrumRows, scrumTable } from '../lib/scrum.js'
import { FIELDS, FINAL_FIELDS } from '../lib/seed.js'

export const DRAFT_PREFIX = 'scrum-'
const SEPARATOR = ':'
const FIELD_ORDER = [...FIELDS, ...FINAL_FIELDS]

// null이면 아직 고르지 않은 것이므로 이번 주차를 보여준다.
let pickedWeek = null

const nameOf = (entry, key) => `${entry.id}${SEPARATOR}${key}`

// 저장 전이라도 화면에 적힌 글을 기준으로 한다.
const onScreen = (form, entries, columns) => {
  const values = formValues(form)
  return entries.map((entry) => ({
    ...entry, ...Object.fromEntries(columns.map(({ key }) => [key, values[nameOf(entry, key)]])),
  }))
}

const changesByEntry = (form) => {
  const values = formValues(form)
  return changedNames(form).reduce((all, name) => {
    const [id, key] = name.split(SEPARATOR)
    return { ...all, [id]: { ...all[id], [key]: values[name] } }
  }, {})
}

// 하나가 실패해도 나머지 저장이 끝난 뒤에 알린다.
const saveChanges = async (store, changes) => {
  const results = await Promise.allSettled(Object.entries(changes).map(([id, patch]) => store.update('scrum_entries', id, patch)))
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
  drafts.forEach(([name, text]) => { form.elements[name].value = text })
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
    name: nameOf(entry, key), 'data-key': `${DRAFT_PREFIX}${entry.id}-${key}`, maxlength: CELL_MAX, value: entry[key],
  }))))

export const render = (root, { data, now, repaint, save, store }) => {
  const current = currentWeek(data.weeks, todayInSeoul(now))
  const week = data.weeks.find(({ no }) => no === pickedWeek) ?? current
  const prevWeek = data.weeks.find(({ no }) => no === week.no - 1) ?? null
  const columns = columnsOf(week.no)
  const entries = data.scrum_entries
    .filter((entry) => entry.week_no === week.no)
    .sort((a, b) => FIELD_ORDER.indexOf(a.field) - FIELD_ORDER.indexOf(b.field))

  const onsubmit = (event) => {
    event.preventDefault()
    const target = event.currentTarget
    const changes = changesByEntry(target)
    const cells = Object.values(changes).flatMap(Object.values)
    if (!cells.length) return toast('바뀐 내용이 없어요.')
    if (cells.some((text) => text.length > CELL_MAX)) return toast(`한 칸에는 ${CELL_MAX}자까지 쓸 수 있어요.`, true)
    return save(() => saveChanges(store, changes), { form: target, message: '저장했어요.' })
  }

  const form = h('form', { class: 'scrum', onsubmit },
    entries.map((entry) => entryRow(entry, columns)),
    h('div', { class: 'actions scrum-actions' },
      h('button', { class: 'primary' }, '저장'),
      h('button', { type: 'button', onclick: () => fillFromTasks(form, { entries, tasks: data.tasks, week, prevWeek, columns }) }, '할 일에서 불러오기'),
      h('button', { type: 'button', onclick: () => copyTable(onScreen(form, entries, columns), week.no) }, '표 복사')))

  root.replaceChildren(
    h('div', { class: 'page-head' },
      h('h1', null, '주간 스크럼'),
      h('p', { class: 'muted' }, `${week.no}주차 · 제출 마감 ${dueText(week)}`)),
    weekPicker(data.weeks, week, current, repaint),
    form)
}
