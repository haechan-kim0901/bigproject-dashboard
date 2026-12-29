import { field, h, select, toast } from '../lib/dom.js'
import { changedNames, formValues, pick, revertFields } from '../lib/drafts.js'
import { dueWord, shortDate, todayInSeoul } from '../lib/schedule.js'
import { FIELDS, FINAL_FIELDS } from '../lib/seed.js'
import { isLate, ownerOf, STATUSES, statusPatch, validateTask } from '../lib/tasks.js'
import { memberOptions } from './shared.js'

// 카드와 표가 함께 쓰는 할 일 조각
export const HIDDEN_MESSAGE = '지금 고른 조건에서는 보이지 않아요.'
export const NO_FIELD = '분야 없음'
export const FIELD_NAMES = [...FIELDS, ...FINAL_FIELDS].map((name) => [name, name])
export const FIELD_OPTIONS = [['', NO_FIELD], ...FIELD_NAMES]
const DONE_SHOWN = 5

let openIds = new Set()
let editingIds = new Set()
let allDone = false

export const resetParts = () => {
  openIds = new Set()
  editingIds = new Set()
  allDone = false
}

export const isOpen = ({ id }) => openIds.has(id)
export const isEditing = ({ id }) => editingIds.has(id)

// 끝난 일은 최근 것만 먼저 보여준다. 펼치거나 고치던 일은 접히는 자리로 밀려나도 남긴다.
export const recentDone = (done) =>
  (allDone ? done : done.filter((task, index) => index < DONE_SHOWN || isOpen(task) || isEditing(task)))

export const allDoneButton = (done, { repaint }) => !allDone && done.length > DONE_SHOWN
  && h('button', { type: 'button', class: 'plain', onclick: () => { allDone = true; repaint() } }, `완료 ${done.length}개 모두 보기`)

const startEditing = (id) => { editingIds = new Set([...editingIds, id]) }
const stopEditing = (id) => { editingIds = new Set([...editingIds].filter((item) => item !== id)) }

const toggleOpen = (id) => {
  openIds = openIds.has(id) ? new Set([...openIds].filter((item) => item !== id)) : new Set([...openIds, id])
}

export const editForm = (task, { data, save, store, repaint, isHidden }) => {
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
    // 담당자 칸 하나가 저장소에서는 두 값이다. 늘 함께 바꾼다.
    const names = changedNames(form).flatMap((name) => (name === 'assignee_id' ? [name, 'for_all'] : [name]))
    const patch = pick(result.value, names)
    const update = async () => {
      if (Object.keys(patch).length) await store.update('tasks', task.id, patch)
      stopEditing(task.id)
    }
    return save(update, { form, message: isHidden({ ...task, ...patch }) ? `저장했어요. ${HIDDEN_MESSAGE}` : '저장했어요.' })
  }
  return h('form', { class: 'edit', onsubmit },
    field('할 일 제목', h('input', { name: 'title', 'data-key': `${prefix}title`, value: task.title })),
    field('담당자', select({ name: 'assignee_id', 'data-key': `${prefix}assignee`, value: ownerOf(task) ?? '' }, memberOptions(data.members))),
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

export const dueLabel = (task, today) => task.due_date && h('span', {
  class: isLate(task, today) ? 'late' : null,
}, task.status === 'done' ? `기한 ${shortDate(task.due_date)}` : dueWord(task.due_date, today))


const blockedToggle = (task, { save, store }) => h('label', { class: 'check' },
  h('input', {
    type: 'checkbox', checked: task.blocked, 'data-focus': `blocked-${task.id}`,
    onchange: (event) => {
      const blocked = event.currentTarget.checked
      save(() => store.update('tasks', task.id, { blocked }))
    },
  }),
  h('span', null, '막힘'))

export const statusSelect = (task, { save, store }) => select({
  'aria-label': '상태', 'data-focus': `status-${task.id}`, value: task.status,
  onchange: (event) => {
    const status = event.currentTarget.value
    save(() => store.update('tasks', task.id, statusPatch(status, new Date())))
  },
}, STATUSES.map(({ key, label }) => [key, label]))

export const moreButton = (task, { repaint }) => h('button', {
  type: 'button', class: 'plain', 'data-focus': `more-${task.id}`, 'aria-expanded': String(isOpen(task)),
  onclick: () => { toggleOpen(task.id); repaint() },
}, isOpen(task) ? '접기' : '더보기')

export const blockedText = (task) => `막힘: ${task.blocked_reason || '이유를 아직 적지 않았어요.'}`

const actions = (task, { save, store, repaint }) => h('div', { class: 'actions' },
  h('button', { type: 'button', class: 'plain', 'data-focus': `edit-${task.id}`, onclick: () => { startEditing(task.id); repaint() } }, '수정'),
  h('button', {
    type: 'button', class: 'plain',
    onclick: () => {
      if (!confirm(`'${task.title}' 할 일을 삭제할까요? 되돌릴 수 없어요.`)) return
      save(() => store.remove('tasks', task.id))
    },
  }, '삭제'))

export const details = (task, context) => h('div', { class: 'task-more' },
  blockedToggle(task, context),
  task.blocked && reasonForm(task, context),
  actions(task, context))
