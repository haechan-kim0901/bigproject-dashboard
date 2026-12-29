import { SUPABASE } from './config.js'
import { connectSupabase } from './connect.js'
import { createDemoStore } from './demo.js'
import { h, toast } from './lib/dom.js'
import { clearAllDrafts, clearFields, hasDraft, refillFields, settle, snapshot } from './lib/drafts.js'
import { createLoader } from './lib/loader.js'
import { createPainter } from './lib/painter.js'
import { applyRow, dropRow, inOrder } from './lib/state.js'
import { filterTasks, openTasks } from './lib/tasks.js'
import { PHONE, render as home, reset as resetHome } from './views/home.js'
import { render as links, reset as resetLinks } from './views/links.js'
import { renderConnecting, renderNamePicker, renderNotConnected, renderSignIn } from './views/login.js'
import { render as schedule } from './views/schedule.js'
import { DRAFT_PREFIX as SCRUM_PREFIX, leave as leaveScrum, render as scrum, reset as resetScrum } from './views/scrum.js'
import { NAME_MAX, render as settings } from './views/settings.js'
import { drawShell, hideShell, startShell } from './views/shell.js'
import { leave as leaveTasks, render as tasks, reset as resetTasks } from './views/tasks.js'
import { badge as timerBadge, render as timer, reset as resetTimer, startClock } from './views/timer.js'

const VIEWS = { home, tasks, scrum, timer, links, schedule, settings }

const MEMBER_KEY = 'dashboard.memberId'
const CLOCK_MS = 60_000
const POLL_MS = 30_000
const SLOW_START_MS = 1_000

const root = document.getElementById('app')
const top = document.getElementById('top')
const connection = document.getElementById('connection')
const demo = new URLSearchParams(location.search).has('demo')

let store
let loader = null
let unsubscribe = null
let writes = 0
let state = { signedIn: false, data: null, notice: '', memberId: localStorage.getItem(MEMBER_KEY) }
const saving = new Set()

const setState = (patch) => { state = { ...state, ...patch } }

// 읽기와 실시간 알림이 모두 정상일 때만 "연결 끊김"을 숨긴다.
let health = { load: true, live: true }
const setHealth = (patch) => {
  health = { ...health, ...patch }
  connection.hidden = health.load && health.live
}

const routeName = () => {
  const name = location.hash.slice(1)
  return name in VIEWS ? name : 'home'
}

const setMember = (memberId) => {
  resetHome()
  resetTasks()
  resetScrum()
  resetLinks()
  setState({ memberId })
  if (memberId) localStorage.setItem(MEMBER_KEY, memberId)
  else localStorage.removeItem(MEMBER_KEY)
  painter.paintNow()
}

const drawTop = (me) => {
  if (!me) return hideShell(top)
  const { settings: { team_name: team }, tasks: allTasks } = state.data
  const route = routeName()
  return drawShell(top, {
    route, team, me: me.name,
    mine: openTasks(filterTasks(allTasks, { person: me.id })).length,
    badge: route === 'timer' ? null : timerBadge(),
  })
}

const draw = () => {
  const { data, memberId, notice, signedIn } = state
  const me = data?.members.find((member) => member.id === memberId)
  drawTop(me)
  if (!signedIn) return renderSignIn(root, { demo, notice, signIn })
  if (!data) return renderConnecting(root, { retry: () => loader.refresh() })
  if (!me) return renderNamePicker(root, { data, chooseMember: setMember, addMember })
  return VIEWS[routeName()](root, {
    data, me, latest: () => state.data, now: new Date(), store: trackedStore, save,
    repaint: () => painter.request({ own: true }),
    changeMember: () => setMember(null),
    signOut,
  })
}

const painter = createPainter(root, draw)

const afterWrite = (data) => {
  writes += 1
  setState({ data })
}

// 저장에 성공한 행은 다시 읽기를 기다리지 않고 바로 화면 데이터에 반영한다.
const trackedStore = {
  async insert(table, row) {
    const saved = await store.insert(table, row)
    if (state.data) afterWrite(applyRow(state.data, table, saved))
    return saved
  },
  async update(table, key, patch) {
    const saved = await store.update(table, key, patch)
    if (state.data) afterWrite(applyRow(state.data, table, saved))
    return saved
  },
  async remove(table, key) {
    await store.remove(table, key)
    if (state.data) afterWrite(dropRow(state.data, table, key))
  },
}

const saveErrorText = (error) => {
  if (error.kind === 'network') return '저장하지 못했어요. 인터넷 연결을 확인해 주세요.'
  if (error.kind === 'denied') return '저장하지 못했어요. 이미 삭제되었거나 권한이 없는 항목이에요.'
  return '저장하지 못했어요. 잠시 뒤 다시 시도해 주세요.'
}

// resetKeys: 추가하자마자 비우는 칸. 실패하면 되돌려 놓는다.
// 비우는 칸이 없는 form은 저장이 끝날 때까지 한 번만 저장한다.
const save = async (action, { form = null, resetKeys = [], message = '' } = {}) => {
  const submitted = form ? snapshot(form) : new Map()
  const lock = resetKeys.length ? null : submitted.keys().next().value
  if (lock && saving.has(lock)) {
    toast('저장하고 있어요. 잠시 뒤 다시 눌러 주세요.')
    return false
  }
  if (lock) saving.add(lock)
  const cleared = clearFields(root, submitted, resetKeys)
  try {
    await action()
  } catch (error) {
    if (error.name !== 'StoreError') console.error(error)
    refillFields(root, cleared)
    toast(saveErrorText(error), true)
    painter.request({ own: true })
    loader?.refresh() // 접속이 끝났거나 조원이 지운 항목이면 화면에 드러나게 한다.
    return false
  } finally {
    saving.delete(lock)
  }
  settle(root, submitted)
  if (message) toast(message)
  painter.request({ own: true })
  loader?.refresh()
  return true
}

const addMember = async (form, input) => {
  const name = input.trim()
  if (!name || name.length > NAME_MAX) return toast(`이름을 ${NAME_MAX}자 안으로 입력해 주세요.`, true)
  let member
  const sort = Math.max(0, ...state.data.members.map((item) => item.sort)) + 1
  const saved = await save(async () => { member = await trackedStore.insert('members', { name, sort }) }, { form, resetKeys: ['gate-name'] })
  return saved && setMember(member.id)
}

const disconnect = () => {
  loader?.stop()
  unsubscribe?.()
  loader = null
  unsubscribe = null
}

const endSession = (notice) => {
  disconnect()
  setHealth({ load: true, live: true })
  setState({ signedIn: false, data: null, notice })
  painter.paintNow()
}

const connect = () => {
  disconnect()
  setState({ signedIn: true, data: null, notice: '' })
  painter.paintNow()
  let writesAtStart = 0
  loader = createLoader({
    load: () => {
      writesAtStart = writes
      return store.loadAll()
    },
    onData: (data) => {
      setHealth({ load: true })
      // 읽는 사이 내가 저장했다면 이 결과는 옛 내용이다. 저장이 부른 다음 읽기를 기다린다.
      if (writesAtStart !== writes) return
      const first = !state.data
      setState({ data: inOrder(data) })
      if (first) painter.paintNow()
      else painter.request()
    },
    onError: (error) => {
      if (error.kind === 'denied') return endSession('접속이 끝났어요. 팀 코드를 다시 넣어 주세요.')
      if (error.name !== 'StoreError') console.error(error)
      return setHealth({ load: false })
    },
  })
  unsubscribe = store.subscribe({
    onChange: () => loader?.refresh(),
    onStatus: (status) => {
      setHealth({ live: status !== 'offline' })
      loader?.refresh()
    },
  })
  loader.refresh()
}

// 문제가 있으면 보여줄 문구를, 없으면 null을 돌려준다.
const signIn = async (code) => {
  try {
    await store.signIn(code)
  } catch (error) {
    if (error.kind === 'code') return '팀 코드가 맞지 않아요.'
    if (error.kind === 'limit') return '여러 번 시도해서 잠시 막혔어요. 몇 분 뒤 다시 시도해 주세요.'
    console.error(error)
    return '연결하지 못했어요. 인터넷 연결을 확인하고 다시 시도해 주세요.'
  }
  connect()
  return null
}

const signOut = async () => {
  if (hasDraft(root, SCRUM_PREFIX) && !confirm('저장하지 않은 스크럼이 있어요. 버리고 나갈까요?')) return
  try {
    await store.signOut()
  } catch (error) {
    console.error(error)
    toast('나가지 못했어요. 다시 시도해 주세요.', true)
    return
  }
  root.replaceChildren()
  clearAllDrafts()
  localStorage.removeItem(MEMBER_KEY)
  resetHome()
  resetTasks()
  resetScrum()
  resetLinks()
  resetTimer()
  setState({ memberId: null })
  endSession('')
}

const start = async () => {
  if (!demo && !SUPABASE.url) {
    renderNotConnected(root)
    return
  }
  store = demo ? createDemoStore() : await connectSupabase(SUPABASE)
  window.addEventListener('hashchange', () => {
    if (routeName() !== 'scrum') leaveScrum()
    if (routeName() !== 'tasks') leaveTasks()
    painter.paintNow()
    window.scrollTo(0, 0)
  })
  window.addEventListener('offline', () => setHealth({ load: false }))
  window.addEventListener('online', () => (loader ? loader.refresh() : setHealth({ load: true })))
  // 스크럼은 글이 길어서 저장하지 않고 닫으면 아깝다.
  window.addEventListener('beforeunload', (event) => { if (hasDraft(root, SCRUM_PREFIX)) event.preventDefault() })
  PHONE.addEventListener('change', () => { if (state.data) painter.request() })
  startShell(top)
  startClock(() => { if (state.data) painter.request() })
  setInterval(() => { if (state.data) painter.request() }, CLOCK_MS)
  setInterval(() => { if (!health.live) loader?.refresh() }, POLL_MS)
  // 로그인 갱신이 늦어지면 빈 화면 대신 상황을 알린다.
  const slowStart = setTimeout(() => renderConnecting(root, { retry: () => location.reload() }), SLOW_START_MS)
  const resumed = await store.hasSession()
  clearTimeout(slowStart)
  if (resumed) connect()
  else draw()
}

start().catch((error) => {
  console.error(error)
  root.replaceChildren(h('p', null, '화면을 열지 못했어요. 새로고침해 주세요.'))
})
