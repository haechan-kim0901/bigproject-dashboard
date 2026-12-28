import { field, h, select, toast } from '../lib/dom.js'
import { changedNames, formValues, pick, revertFields } from '../lib/drafts.js'
import { shortDate, todayInSeoul } from '../lib/schedule.js'
import { FIELDS, FINAL_FIELDS } from '../lib/seed.js'
import { filterMine, groupByStatus, STATUSES, statusPatch, validateTask } from '../lib/tasks.js'
import { memberName, memberOptions } from './shared.js'

const TITLE_KEY = 'new-title'
const DATE_KEY = 'new-date'
const FIELD_OPTIONS = [['', '분야 없음'], ...[...FIELDS, ...FINAL_FIELDS].map((name) => [name, name])]

let mineOnly = false
let editingIds = new Set()

const startEditing = (id) => { editingIds = new Set([...editingIds, id]) }
const stopEditing = (id) => { editingIds = new Set([...editingIds].filter((item) => item !== id)) }

const addForm = ({ data, me, save, store }) => {
  const onsubmit = async (event) => {
    event.preventDefault()
    const form = event.currentTarget
    const result = validateTask(formValues(form))
    if (!result.ok) return toast(result.message, true)
    return save(() => store.insert('tasks', result.value), { form, resetKeys: [TITLE_KEY, DATE_KEY] })
  }
  return h('form', { class: 'quick', onsubmit },
    field('새 할 일', h('input', { name: 'title', 'data-key': TITLE_KEY, autocomplete: 'off', placeholder: '제목만 적고 Enter' })),
    field('담당자', select({ name: 'assignee_id', 'data-key': 'new-assignee', value: me.id }, memberOptions(data.members))),
    field('기한', h('input', { name: 'due_date', type: 'date', 'data-key': DATE_KEY })),
    field('분야', select({ name: 'field', 'data-key': 'new-field', value: '' }, FIELD_OPTIONS)),
    h('button', { class: 'primary' }, '추가'))
}

const editForm = (task, { data, save, store, repaint }) => {
  const prefix = `edit-${task.id}-`
  const cancel = (event) => {
    revertFields(event.currentTarget.form)
    stopEditing(task.id)
    repaint()
  }
  const onsubmit = async (event) => {
    event.preventDefault()
    const form = event.currentTarget
    const result = validateTask(formValues(form))
    if (!result.ok) return toast(result.message, true)
    const patch = pick(result.value, changedNames(form))
    const update = async () => {
      if (Object.keys(patch).length) await store.update('tasks', task.id, patch)
      stopEditing(task.id)
    }
    return save(update, { form, message: '저장했어요.' })
  }
  return h('form', { class: 'edit', onsubmit },
    field('할 일 제목', h('input', { name: 'title', 'data-key': `${prefix}title`, value: task.title })),
    field('담당자', select({ name: 'assignee_id', 'data-key': `${prefix}assignee`, value: task.assignee_id ?? '' }, memberOptions(data.members))),
    field('기한', h('input', { name: 'due_date', type: 'date', 'data-key': `${prefix}date`, value: task.due_date ?? '' })),
    field('분야', select({ name: 'field', 'data-key': `${prefix}field`, value: task.field ?? '' }, FIELD_OPTIONS)),
    h('div', { class: 'actions' },
      h('button', { class: 'primary' }, '저장'),
      h('button', { type: 'button', class: 'plain', onclick: cancel }, '취소')))
}

const reasonForm = (task, { save, store }) => {
  const onsubmit = (event) => {
    event.preventDefault()
    const form = event.currentTarget
    const reason = formValues(form).blocked_reason.trim()
    save(() => store.update('tasks', task.id, { blocked_reason: reason }), { form, message: '저장했어요.' })
  }
  return h('form', { class: 'reason', onsubmit },
    field('막힌 이유', h('input', { name: 'blocked_reason', maxlength: 200, 'data-key': `reason-${task.id}`, value: task.blocked_reason })),
    h('button', { 'aria-label': '이유 저장' }, '저장'))
}

const dueLabel = (task, today) => task.due_date && h('span', {
  class: task.status !== 'done' && task.due_date < today ? 'late' : null,
}, `${shortDate(task.due_date)}까지`)

const meta = (task, { data, now }) => {
  const parts = [memberName(data.members, task.assignee_id), dueLabel(task, todayInSeoul(now)), task.field].filter(Boolean)
  return h('p', { class: 'muted' }, parts.flatMap((part, index) => (index ? [' · ', part] : [part])))
}

const controls = (task, { save, store }) => h('div', { class: 'task-row' },
  select({
    'aria-label': '상태', 'data-focus': `status-${task.id}`, value: task.status,
    onchange: (event) => {
      const status = event.currentTarget.value
      save(() => store.update('tasks', task.id, statusPatch(status, new Date())))
    },
  }, STATUSES.map(({ key, label }) => [key, label])),
  h('label', { class: 'check' },
    h('input', {
      type: 'checkbox', checked: task.blocked, 'data-focus': `blocked-${task.id}`,
      onchange: (event) => {
        const blocked = event.currentTarget.checked
        save(() => store.update('tasks', task.id, { blocked }))
      },
    }),
    h('span', null, '막힘')))

const actions = (task, { save, store, repaint }) => h('div', { class: 'actions' },
  h('button', { type: 'button', class: 'plain', 'data-focus': `edit-${task.id}`, onclick: () => { startEditing(task.id); repaint() } }, '수정'),
  h('button', {
    type: 'button', class: 'plain',
    onclick: () => {
      if (!confirm(`'${task.title}' 할 일을 삭제할까요? 되돌릴 수 없어요.`)) return
      save(() => store.remove('tasks', task.id))
    },
  }, '삭제'))

const card = (task, context) => {
  const editing = editingIds.has(task.id)
  return h('article', { class: task.blocked ? 'task is-blocked' : 'task', 'aria-label': task.title },
    editing
      ? editForm(task, context)
      : [h('h3', null, task.title), meta(task, context), controls(task, context),
        task.blocked && reasonForm(task, context), actions(task, context)])
}

export const render = (root, context) => {
  const { data, me, repaint } = context
  const groups = groupByStatus(mineOnly ? filterMine(data.tasks, me.id) : data.tasks)
  root.replaceChildren(
    h('h1', null, '할 일'),
    addForm(context),
    h('label', { class: 'check' },
      h('input', {
        type: 'checkbox', checked: mineOnly, 'data-focus': 'mine-only',
        onchange: (event) => { mineOnly = event.currentTarget.checked; repaint() },
      }),
      h('span', null, '내 것만 보기')),
    h('div', { class: 'board' }, STATUSES.map(({ key, label }) =>
      h('section', { class: 'column', 'aria-label': label },
        h('h2', null, `${label} `, h('span', null, String(groups[key].length))),
        groups[key].length
          ? groups[key].map((task) => card(task, context))
          : h('p', { class: 'muted' }, '아직 없어요.')))))
}
