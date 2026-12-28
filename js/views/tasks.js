import { field, h, select, toast } from '../lib/dom.js'
import { changedNames, formValues, pick, revertFields } from '../lib/drafts.js'
import { dueWord, shortDate, todayInSeoul } from '../lib/schedule.js'
import { FIELDS, FINAL_FIELDS } from '../lib/seed.js'
import { filterTasks, groupByStatus, isLate, NONE, STATUSES, statusPatch, validateTask } from '../lib/tasks.js'
import { memberName, memberOptions, NO_ASSIGNEE } from './shared.js'

const TITLE_KEY = 'new-title'
const DATE_KEY = 'new-date'
const NO_FIELD = '분야 없음'
const FIELD_NAMES = [...FIELDS, ...FINAL_FIELDS].map((name) => [name, name])
const FIELD_OPTIONS = [['', NO_FIELD], ...FIELD_NAMES]
const DONE_SHOWN = 5

const ALL = { person: '', field: '' }
const HIDDEN_MESSAGE = '지금 고른 조건에서는 보이지 않아요.'

let filter = ALL
let allDone = false
let optionsOpen = false // 휴대폰에서 새 할 일의 담당자, 기한, 분야를 펼쳤는지
let openIds = new Set()
let editingIds = new Set()

export const showTasks = (wanted = {}) => { filter = { ...ALL, ...wanted } }

export const reset = () => {
  filter = ALL
  allDone = false
  optionsOpen = false
  openIds = new Set()
  editingIds = new Set()
}

const isHidden = (task) => !filterTasks([task], filter).length

const startEditing = (id) => { editingIds = new Set([...editingIds, id]) }
const stopEditing = (id) => { editingIds = new Set([...editingIds].filter((item) => item !== id)) }

const toggleOpen = (id) => {
  openIds = openIds.has(id) ? new Set([...openIds].filter((item) => item !== id)) : new Set([...openIds, id])
}

const addForm = ({ data, me, repaint, save, store }) => {
  const onsubmit = async (event) => {
    event.preventDefault()
    const form = event.currentTarget
    const result = validateTask(formValues(form))
    if (!result.ok) return toast(result.message, true)
    return save(() => store.insert('tasks', result.value), {
      form, resetKeys: [TITLE_KEY, DATE_KEY],
      message: isHidden(result.value) ? `추가했어요. ${HIDDEN_MESSAGE}` : '',
    })
  }
  return h('form', { class: optionsOpen ? 'quick' : 'quick short', onsubmit },
    field('새 할 일', h('input', { name: 'title', 'data-key': TITLE_KEY, autocomplete: 'off', placeholder: '제목만 적고 Enter' })),
    field('담당자', select({ name: 'assignee_id', 'data-key': 'new-assignee', value: me.id }, memberOptions(data.members))),
    field('기한', h('input', { name: 'due_date', type: 'date', 'data-key': DATE_KEY })),
    field('분야', select({ name: 'field', 'data-key': 'new-field', value: '' }, FIELD_OPTIONS)),
    h('button', { class: 'primary' }, '추가'),
    !optionsOpen && h('button', { type: 'button', class: 'plain more-options', onclick: () => { optionsOpen = true; repaint() } }, '담당자, 기한, 분야 정하기'))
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
    return save(update, { form, message: isHidden({ ...task, ...patch }) ? `저장했어요. ${HIDDEN_MESSAGE}` : '저장했어요.' })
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
  class: isLate(task, today) ? 'late' : null,
}, task.status === 'done' ? `기한 ${shortDate(task.due_date)}` : dueWord(task.due_date, today))

const meta = (task, { data, now }) => {
  const parts = [memberName(data.members, task.assignee_id), dueLabel(task, todayInSeoul(now)), task.field].filter(Boolean)
  return h('p', { class: 'muted' }, parts.flatMap((part, index) => (index ? [' · ', part] : [part])))
}

const blockedToggle = (task, { save, store }) => h('label', { class: 'check' },
  h('input', {
    type: 'checkbox', checked: task.blocked, 'data-focus': `blocked-${task.id}`,
    onchange: (event) => {
      const blocked = event.currentTarget.checked
      save(() => store.update('tasks', task.id, { blocked }))
    },
  }),
  h('span', null, '막힘'))

const controls = (task, { save, store, repaint }) => h('div', { class: 'task-row' },
  select({
    'aria-label': '상태', 'data-focus': `status-${task.id}`, value: task.status,
    onchange: (event) => {
      const status = event.currentTarget.value
      save(() => store.update('tasks', task.id, statusPatch(status, new Date())))
    },
  }, STATUSES.map(({ key, label }) => [key, label])),
  h('button', {
    type: 'button', class: 'plain', 'data-focus': `more-${task.id}`, 'aria-expanded': String(openIds.has(task.id)),
    onclick: () => { toggleOpen(task.id); repaint() },
  }, openIds.has(task.id) ? '접기' : '더보기'))

const actions = (task, { save, store, repaint }) => h('div', { class: 'actions' },
  h('button', { type: 'button', class: 'plain', 'data-focus': `edit-${task.id}`, onclick: () => { startEditing(task.id); repaint() } }, '수정'),
  h('button', {
    type: 'button', class: 'plain',
    onclick: () => {
      if (!confirm(`'${task.title}' 할 일을 삭제할까요? 되돌릴 수 없어요.`)) return
      save(() => store.remove('tasks', task.id))
    },
  }, '삭제'))

const details = (task, context) => h('div', { class: 'task-more' },
  blockedToggle(task, context),
  task.blocked && reasonForm(task, context),
  actions(task, context))

const card = (task, context) => {
  const editing = editingIds.has(task.id)
  const open = openIds.has(task.id)
  return h('article', { class: task.blocked ? 'task is-blocked' : 'task', 'aria-label': task.title },
    editing
      ? editForm(task, context)
      : [h('h3', null, task.title), meta(task, context),
        task.blocked && !open && h('p', { class: 'late' }, `막힘: ${task.blocked_reason || '이유를 아직 적지 않았어요.'}`),
        controls(task, context), open && details(task, context)])
}

const filters = ({ data, me, repaint }) => {
  const others = data.members.filter((member) => member.id !== me.id).map(({ id, name }) => [id, name])
  const pickFilter = (name) => (event) => { filter = { ...filter, [name]: event.currentTarget.value }; repaint() }
  return h('div', { class: 'filters' },
    field('누구 일', select({ 'data-focus': 'filter-person', value: filter.person, onchange: pickFilter('person') },
      [['', '모두'], [me.id, `나 (${me.name})`], ...others, [NONE, NO_ASSIGNEE]])),
    field('어떤 분야', select({ 'data-focus': 'filter-field', value: filter.field, onchange: pickFilter('field') },
      [['', '모두'], ...FIELD_NAMES, [NONE, NO_FIELD]])))
}

const column = ({ key, label }, tasks, context) => {
  const folded = key === 'done' && !allDone && tasks.length > DONE_SHOWN
  // 펼치거나 고치던 카드는 접히는 자리로 밀려나도 남긴다.
  const inUse = ({ id }) => openIds.has(id) || editingIds.has(id)
  const shown = folded ? tasks.filter((task, index) => index < DONE_SHOWN || inUse(task)) : tasks
  return h('section', { class: 'column', 'aria-label': label },
    h('h2', null, `${label} `, h('span', null, String(tasks.length))),
    tasks.length
      ? shown.map((task) => card(task, context))
      : h('p', { class: 'muted' }, filter.person || filter.field ? '조건에 맞는 일이 없어요.' : '아직 없어요.'),
    folded && h('button', { type: 'button', class: 'plain', onclick: () => { allDone = true; context.repaint() } }, `완료 ${tasks.length}개 모두 보기`))
}

export const render = (root, context) => {
  const { data } = context
  // 고른 조원이 삭제되면 모두 보여준다.
  if (filter.person && filter.person !== NONE && !data.members.some(({ id }) => id === filter.person)) filter = { ...filter, person: '' }
  const groups = groupByStatus(filterTasks(data.tasks, filter))
  root.replaceChildren(
    h('h1', null, '할 일'),
    addForm(context),
    filters(context),
    h('div', { class: 'board' }, STATUSES.map((status) => column(status, groups[status.key], context))))
}
