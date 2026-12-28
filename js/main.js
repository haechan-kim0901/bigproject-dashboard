import { SUPABASE } from './config.js'
import { createDemoStore } from './demo.js'
import { h, toast } from './lib/dom.js'
import { clearAllDrafts, settle, snapshot } from './lib/drafts.js'
import { createPainter } from './lib/painter.js'
import { render as home } from './views/home.js'
import { renderNamePicker, renderNotConnected, renderSignIn } from './views/login.js'
import { render as schedule } from './views/schedule.js'
import { NAME_MAX, render as settings } from './views/settings.js'
import { render as tasks } from './views/tasks.js'

const VIEWS = {
  home: { label: '홈', render: home },
  tasks: { label: '할 일', render: tasks },
  schedule: { label: '일정', render: schedule },
  settings: { label: '설정', render: settings },
}

const MEMBER_KEY = 'dashboard.memberId'
const CLOCK_MS = 60_000
const NETWORK_MESSAGE = '저장하지 못했어요. 인터넷 연결을 확인해 주세요.'

const root = document.getElementById('app')
const top = document.getElementById('top')
const connection = document.getElementById('connection')
const demo = new URLSearchParams(location.search).has('demo')

let store
let state = { data: null, memberId: localStorage.getItem(MEMBER_KEY) }
let latestLoad = 0
let unsubscribe = null
const saving = new Set()

const routeName = () => {
  const name = location.hash.slice(1)
  return name in VIEWS ? name : 'home'
}

const showOffline = (offline) => { connection.hidden = !offline }

const setMember = (memberId) => {
  state = { ...state, memberId }
  if (memberId) localStorage.setItem(MEMBER_KEY, memberId)
  else localStorage.removeItem(MEMBER_KEY)
  painter.paintNow()
}

const drawTop = (me) => {
  top.hidden = !me
  if (!me) return top.replaceChildren()
  const route = routeName()
  return top.replaceChildren(
    h('div', { class: 'who' }, h('b', null, state.data.settings.team_name), h('span', null, me.name)),
    h('nav', { 'aria-label': '메뉴' }, Object.entries(VIEWS).map(([name, view]) =>
      h('a', { href: `#${name}`, 'aria-current': name === route ? 'page' : null }, view.label))))
}

const draw = () => {
  if (!state.data) {
    drawTop(null)
    renderSignIn(root, { demo, signIn })
    return
  }
  const me = state.data.members.find((member) => member.id === state.memberId)
  drawTop(me)
  if (!me) {
    renderNamePicker(root, { data: state.data, chooseMember: setMember, addMember })
    return
  }
  VIEWS[routeName()].render(root, {
    data: state.data, me, now: new Date(), store, save,
    repaint: () => painter.request({ own: true }),
    changeMember: () => setMember(null),
    signOut,
  })
}

const painter = createPainter(root, draw)

const refresh = async (options) => {
  const load = latestLoad + 1
  latestLoad = load
  try {
    const data = await store.loadAll()
    if (load !== latestLoad) return
    state = { ...state, data }
    showOffline(false)
  } catch (error) {
    if (load !== latestLoad) return
    console.error(error)
    showOffline(true)
  }
  if (state.data) painter.request(options)
}

const saveErrorText = (error) => {
  if (error.kind === 'network') return NETWORK_MESSAGE
  if (error.kind === 'denied') return '저장하지 못했어요. 이미 삭제되었거나 권한이 없는 항목이에요.'
  return '저장하지 못했어요. 잠시 뒤 다시 시도해 주세요.'
}

// 저장이 끝난 뒤에만 화면을 바꾼다. form을 주면 저장하는 동안 다시 눌러도 한 번만 저장한다.
const save = async (action, { form = null, resetKeys = [], message = '' } = {}) => {
  const submitted = form ? snapshot(form) : new Map()
  const lock = submitted.keys().next().value
  if (lock && saving.has(lock)) return false
  if (lock) saving.add(lock)
  try {
    await action()
  } catch (error) {
    if (error.name !== 'StoreError') console.error(error)
    toast(saveErrorText(error), true)
    painter.request({ own: true })
    return false
  } finally {
    saving.delete(lock)
  }
  settle(root, submitted, resetKeys)
  if (message) toast(message)
  await refresh({ own: true })
  return true
}

const addMember = async (form, input) => {
  const name = input.trim()
  if (!name || name.length > NAME_MAX) return toast(`이름을 ${NAME_MAX}자 안으로 입력해 주세요.`, true)
  let member
  const sort = Math.max(0, ...state.data.members.map((item) => item.sort)) + 1
  const saved = await save(async () => { member = await store.insert('members', { name, sort }) }, { form, resetKeys: ['gate-name'] })
  return saved && setMember(member.id)
}

const listen = () => {
  unsubscribe?.()
  unsubscribe = store.subscribe({
    onChange: () => refresh(),
    onStatus: (status) => {
      showOffline(status === 'offline')
      if (status === 'online') refresh()
    },
  })
}

const openDashboard = async () => {
  state = { ...state, data: await store.loadAll() }
  listen()
  painter.paintNow()
}

// 문제가 있으면 보여줄 문구를, 없으면 null을 돌려준다.
const signIn = async (code) => {
  try {
    await store.signIn(code)
    await openDashboard()
    return null
  } catch (error) {
    if (error.kind === 'code') return '팀 코드가 맞지 않아요.'
    console.error(error)
    return '연결하지 못했어요. 인터넷 연결을 확인하고 다시 시도해 주세요.'
  }
}

const signOut = async () => {
  try {
    await store.signOut()
  } catch (error) {
    console.error(error)
    toast('나가지 못했어요. 다시 시도해 주세요.', true)
    return
  }
  unsubscribe?.()
  unsubscribe = null
  latestLoad += 1
  clearAllDrafts()
  root.replaceChildren()
  state = { ...state, data: null }
  setMember(null)
}

const start = async () => {
  if (!demo && !SUPABASE.url) {
    renderNotConnected(root)
    return
  }
  store = createDemoStore()
  window.addEventListener('hashchange', () => { painter.paintNow(); window.scrollTo(0, 0) })
  window.addEventListener('offline', () => showOffline(true))
  window.addEventListener('online', () => { if (state.data) refresh() })
  setInterval(() => { if (state.data) painter.request() }, CLOCK_MS)
  try {
    if (await store.hasSession()) await openDashboard()
    else draw()
  } catch (error) {
    console.error(error)
    draw()
    showOffline(true)
  }
}

start()
