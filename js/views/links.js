import { field, h, select, toast } from '../lib/dom.js'
import { changedNames, formValues, pick, revertFields } from '../lib/drafts.js'
import { CATEGORIES, hostOf, isWebUrl, validateLink } from '../lib/links.js'

const TITLE_KEY = 'link-title'
const URL_KEY = 'link-url'
const HIDDEN_MESSAGE = '지금 고른 종류에서는 보이지 않아요.'

let shown = '' // 보고 있는 종류. 비면 전체
let editingId = null
let focusOn = null // 다시 그린 뒤 커서를 둘 곳

export const reset = () => {
  shown = ''
  editingId = null
  focusOn = null
}

const openEditor = ({ id }) => {
  editingId = id
  focusOn = `[data-key="link-${id}-title"]`
}

// 저장이 끝나기 전에 다른 링크를 열었으면 그 수정 칸은 그대로 둔다.
const closeEditor = ({ id }) => {
  if (editingId !== id) return
  editingId = null
  focusOn = `[data-focus="link-edit-${id}"]`
}

const applyFocus = (root) => {
  if (focusOn) root.querySelector(focusOn)?.focus({ preventScroll: true })
  focusOn = null
}

const isShown = ({ category }) => !shown || category === shown
const withNote = (message, link) => (isShown(link) ? message : `${message} ${HIDDEN_MESSAGE}`)

const options = CATEGORIES.map((name) => [name, name])

const urlInput = (props) => h('input', { name: 'url', inputmode: 'url', autocomplete: 'off', ...props })

const addForm = ({ save, store }) => {
  const onsubmit = (event) => {
    event.preventDefault()
    const form = event.currentTarget
    const result = validateLink(formValues(form))
    if (!result.ok) return toast(result.message, true)
    return save(() => store.insert('links', result.value), { form, resetKeys: [TITLE_KEY, URL_KEY], message: withNote('추가했어요.', result.value) })
  }
  return h('form', { class: 'link-form', onsubmit },
    field('종류', select({ name: 'category', 'data-key': 'link-category', value: shown }, [['', '종류 고르기'], ...options])),
    field('제목', h('input', { name: 'title', 'data-key': TITLE_KEY, autocomplete: 'off', placeholder: '비우면 주소가 제목이 돼요' })),
    field('주소', urlInput({ 'data-key': URL_KEY, placeholder: 'https://' })),
    h('button', { class: 'primary' }, '링크 추가'))
}

const editForm = (link, { repaint, save, store }) => {
  const onsubmit = (event) => {
    event.preventDefault()
    const form = event.currentTarget
    const result = validateLink(formValues(form))
    if (!result.ok) return toast(result.message, true)
    const patch = pick(result.value, changedNames(form))
    return save(async () => {
      if (Object.keys(patch).length) await store.update('links', link.id, patch)
      closeEditor(link)
    }, { form, message: withNote('저장했어요.', { ...link, ...patch }) })
  }
  const cancel = (event) => {
    revertFields(event.currentTarget.form)
    closeEditor(link)
    repaint()
  }
  return h('form', { class: 'link-form', onsubmit },
    field('링크 종류', select({ name: 'category', 'data-key': `link-${link.id}-category`, value: link.category }, options)),
    field('링크 제목', h('input', { name: 'title', 'data-key': `link-${link.id}-title`, value: link.title })),
    field('링크 주소', urlInput({ 'data-key': `link-${link.id}-url`, value: link.url })),
    h('div', { class: 'actions' },
      h('button', { class: 'primary' }, '저장'),
      h('button', { type: 'button', class: 'plain', onclick: cancel }, '취소')))
}

const linkRow = (link, { repaint, save, store }) => {
  const remove = () => {
    if (!confirm(`'${link.title}' 링크를 삭제할까요? 되돌릴 수 없어요.`)) return
    save(() => store.remove('links', link.id))
  }
  const safe = isWebUrl(link.url) // 저장소의 값도 다시 확인하고 연다.
  return [
    h('p', null,
      safe ? h('a', { href: link.url, target: '_blank', rel: 'noopener noreferrer', 'data-focus': `link-${link.id}` }, link.title) : h('b', null, link.title),
      h('small', null, h('span', { class: 'kind' }, link.category), ' ', safe ? hostOf(link.url) : '열 수 없는 주소예요.')),
    h('div', { class: 'actions' },
      h('button', { type: 'button', class: 'plain', 'data-focus': `link-edit-${link.id}`, 'aria-label': `${link.title} 수정`, onclick: () => { openEditor(link); repaint() } }, '수정'),
      h('button', { type: 'button', class: 'plain', 'aria-label': `${link.title} 삭제`, onclick: remove }, '삭제')),
  ]
}

const newestFirst = (a, b) => String(b.created_at).localeCompare(String(a.created_at))

const pills = (links, repaint) => {
  const choice = (name, label, count) => h('button', {
    type: 'button', 'data-focus': `kind-${name}`, 'aria-pressed': String(shown === name),
    onclick: () => { shown = name; repaint() },
  }, `${label} ${count}`)
  return h('div', { class: 'pills kinds', role: 'group', 'aria-label': '자료 종류' },
    choice('', '전체', links.length),
    CATEGORIES.map((name) => choice(name, name, links.filter(({ category }) => category === name).length)))
}

export const render = (root, context) => {
  const all = context.data.links
  const links = all.filter(isShown).sort(newestFirst)
  root.replaceChildren(
    h('div', { class: 'page-head' },
      h('h1', null, '자료 링크'),
      h('p', { class: 'muted' }, '파일은 팀즈나 드라이브에 두고 주소만 모아요.')),
    addForm(context),
    pills(all, context.repaint),
    links.length
      ? h('ul', { class: 'links', 'aria-label': '자료 목록' }, links.map((link) =>
        h('li', null, link.id === editingId ? editForm(link, context) : linkRow(link, context))))
      : h('p', { class: 'muted' }, shown ? '이 종류의 자료가 아직 없어요.' : '아직 모은 자료가 없어요.'))
  applyFocus(root)
}
