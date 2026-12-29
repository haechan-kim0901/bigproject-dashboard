import { field, h, select, toast } from '../lib/dom.js'
import { dropDraft, formValues } from '../lib/drafts.js'
import { todayInSeoul } from '../lib/schedule.js'
import { ALL_MEMBERS, EVERYONE, filterTasks, groupByStatus, NONE, STATES, STATUSES, validateTask } from '../lib/tasks.js'
import { memberOptions, NO_ASSIGNEE, ownerName } from './shared.js'
import {
  allDoneButton, blockedText, details, dueLabel, editForm, FIELD_NAMES, FIELD_OPTIONS, HIDDEN_MESSAGE, isEditing, isOpen, moreButton,
  NO_FIELD, recentDone, resetParts, statusSelect,
} from './task-parts.js'
import { keepTableScroll, taskTable } from './task-table.js'

const TITLE_KEY = 'new-title'
const DATE_KEY = 'new-date'
const ASSIGNEE_KEY = 'new-assignee'
const LAYOUT_KEY = 'dashboard.taskLayout'
const TABLE = 'table'
const EMPTY_FILTERED = '조건에 맞는 일이 없어요.'

const ALL = { person: '', field: '', state: '' }

let filter = ALL
let assignee = '' // 홈에서 일을 맡기려고 고른 조원
let optionsOpen = false // 휴대폰에서 새 할 일의 담당자, 기한, 분야를 펼쳤는지
let layout = localStorage.getItem(LAYOUT_KEY) === TABLE ? TABLE : 'board'

export const showTasks = (wanted = {}) => {
  filter = { ...ALL, ...wanted }
  assignee = ''
}

export const assignTo = (memberId) => {
  showTasks()
  assignee = memberId
  optionsOpen = true
  dropDraft(ASSIGNEE_KEY) // 전에 고르다 만 담당자가 되살아나지 않게 한다.
}

// 맡기지 않고 떠나면 다음 일은 다시 내 일로 시작한다.
export const leave = () => { assignee = '' }

export const reset = () => {
  filter = ALL
  assignee = ''
  optionsOpen = false
  resetParts()
}

const addForm = ({ data, me, isHidden, repaint, save, store }) => {
  const onsubmit = async (event) => {
    event.preventDefault()
    const form = event.currentTarget
    const result = validateTask(formValues(form))
    if (!result.ok) return toast(result.message, true)
    return save(async () => {
      await store.insert('tasks', result.value)
      assignee = '' // 다음 일은 다시 내 일로 시작한다.
    }, {
      form, resetKeys: [TITLE_KEY, DATE_KEY],
      message: isHidden(result.value) ? `추가했어요. ${HIDDEN_MESSAGE}` : '',
    })
  }
  return h('form', { class: optionsOpen ? 'quick' : 'quick short', onsubmit },
    field('새 할 일', h('input', { name: 'title', 'data-key': TITLE_KEY, autocomplete: 'off', placeholder: '제목만 적고 Enter' })),
    field('담당자', select({ name: 'assignee_id', 'data-key': ASSIGNEE_KEY, value: assignee || me.id }, memberOptions(data.members))),
    field('기한', h('input', { name: 'due_date', type: 'date', 'data-key': DATE_KEY })),
    field('분야', select({ name: 'field', 'data-key': 'new-field', value: '' }, FIELD_OPTIONS)),
    h('button', { class: 'primary' }, '추가'),
    !optionsOpen && h('button', { type: 'button', class: 'plain more-options', onclick: () => { optionsOpen = true; repaint() } }, '담당자, 기한, 분야 정하기'))
}

const meta = (task, { data, now }) => {
  const parts = [ownerName(data.members, task), dueLabel(task, todayInSeoul(now)), task.field].filter(Boolean)
  return h('p', { class: 'muted' }, parts.flatMap((part, index) => (index ? [' · ', part] : [part])))
}

const card = (task, context) => h('article', { class: task.blocked ? 'task is-blocked' : 'task', 'aria-label': task.title },
  isEditing(task)
    ? editForm(task, context)
    : [h('h3', null, task.title), meta(task, context),
      task.blocked && !isOpen(task) && h('p', { class: 'late' }, blockedText(task)),
      h('div', { class: 'task-row' }, statusSelect(task, context), moreButton(task, context)),
      isOpen(task) && details(task, context)])

const layoutPicker = ({ repaint }) => {
  const choice = (name, label) => h('button', {
    type: 'button', 'data-focus': `layout-${name}`, 'aria-pressed': String(layout === name),
    onclick: () => { layout = name; localStorage.setItem(LAYOUT_KEY, name); repaint() },
  }, label)
  return h('div', { class: 'segmented', role: 'group', 'aria-label': '보기 방식' }, choice('board', '카드'), choice(TABLE, '표'))
}

const filters = ({ data, me, repaint }) => {
  const others = data.members.filter((member) => member.id !== me.id).map(({ id, name }) => [id, name])
  const pickFilter = (name) => (event) => { filter = { ...filter, [name]: event.currentTarget.value }; repaint() }
  return h('div', { class: 'filters' },
    field('누구 일', select({ 'data-focus': 'filter-person', value: filter.person, onchange: pickFilter('person') },
      [['', '모두'], [me.id, `나 (${me.name})`], ...others, [ALL_MEMBERS, `${EVERYONE}이 맡은 일`], [NONE, NO_ASSIGNEE]])),
    field('어떤 분야', select({ 'data-focus': 'filter-field', value: filter.field, onchange: pickFilter('field') },
      [['', '모두'], ...FIELD_NAMES, [NONE, NO_FIELD]])),
    field('어떤 일', select({ 'data-focus': 'filter-state', value: filter.state, onchange: pickFilter('state') },
      [['', '모두'], ...STATES.map(({ key, label }) => [key, label])])))
}

const isFiltered = () => Object.values(filter).some(Boolean)

const column = ({ key, label }, tasks, context) => h('section', { class: 'column', 'aria-label': label },
  h('h2', null, `${label} `, h('span', null, String(tasks.length))),
  tasks.length
    ? (key === 'done' ? recentDone(tasks) : tasks).map((task) => card(task, context))
    : h('p', { class: 'muted' }, isFiltered() ? EMPTY_FILTERED : '아직 없어요.'),
  key === 'done' && allDoneButton(tasks, context))

const board = (tasks, context) => {
  const groups = groupByStatus(tasks)
  return h('div', { class: 'board' }, STATUSES.map((status) => column(status, groups[status.key], context)))
}

const list = (tasks, context) => {
  if (layout !== TABLE) return board(tasks, context)
  if (!tasks.length) return h('p', { class: 'muted' }, isFiltered() ? EMPTY_FILTERED : '아직 할 일이 없어요.')
  return taskTable(tasks, context)
}

export const render = (root, base) => {
  const { data, now } = base
  // 고른 조원이 삭제되면 모두 보여준다.
  if (!data.members.some(({ id }) => id === assignee)) assignee = ''
  if (filter.person && ![NONE, ALL_MEMBERS].includes(filter.person) && !data.members.some(({ id }) => id === filter.person)) filter = { ...filter, person: '' }
  const today = todayInSeoul(now)
  const context = { ...base, isHidden: (task) => !filterTasks([task], filter, today).length }
  root.replaceChildren(
    h('div', { class: 'page-head' }, h('h1', null, '할 일'), layoutPicker(context)),
    addForm(context),
    filters(context),
    list(filterTasks(data.tasks, filter, today), context))
  keepTableScroll()
}
