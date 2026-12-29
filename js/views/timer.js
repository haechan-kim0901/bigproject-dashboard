import { createAlarm } from '../lib/alarm.js'
import { field, h, toast } from '../lib/dom.js'
import {
  addTime, back, clockText, finish, lateText, next, parseTimer, pause, resume, spentText, startRun, statusOf, stepsOf, toMs,
  DEFAULT_TIMER, ITEMS_MAX, MINUTE_MS, MINUTES_MAX, TITLE_MAX,
} from '../lib/timer.js'

const STORAGE_KEY = 'dashboard.timer'
const TICK_MS = 250
const TALK_PRESETS = ['5', '10', '15']
const PHASE_NOTE = { ok: '', soon: '곧 끝나요', over: '시간이 끝났어요' }

const alarm = createAlarm()
let timer = parseTimer(localStorage.getItem(STORAGE_KEY))
let seen = null // 방금 전에 본 안건과 상태. 끝나는 순간을 한 번만 알린다.
let focusOn = [] // 다시 그린 뒤 커서를 둘 곳. 앞의 것이 없으면 다음 것을 쓴다.

const isRunning = () => Boolean(timer.run && !timer.run.done && timer.run.since !== null)
const needsSound = () => timer.sound && isRunning()

const noteText = (run, { phase, late }) => [
  run.since === null ? '멈춤' : PHASE_NOTE[phase],
  run.steps.length > 1 && lateText(late),
].filter(Boolean).join(' · ')

const tick = () => {
  document.querySelectorAll('[data-sound-hint]').forEach((node) => { node.hidden = !needsSound() || alarm.ready() })
  const { run } = timer
  if (!run || run.done) return
  const status = statusOf(run, Date.now())
  alarm.keep(status.left)
  document.querySelectorAll('[data-clock]').forEach((node) => {
    node.textContent = clockText(status.left)
    node.dataset.phase = status.phase
  })
  document.querySelectorAll('[data-note]').forEach((node) => { node.textContent = noteText(run, status) })
  if (seen?.index === run.index && seen.phase !== 'over' && status.phase === 'over') {
    toast(`${run.steps[run.index].title}: 시간이 끝났어요.`)
  }
  seen = { index: run.index, phase: status.phase }
}

const bookAlarm = () => {
  alarm.book(needsSound() ? statusOf(timer.run, Date.now()).left : null)
  tick()
}

const syncAlarm = () => {
  bookAlarm()
  if (needsSound() && !alarm.ready()) alarm.unlock().then(bookAlarm).catch((error) => console.error(error))
}

const change = (patch) => {
  timer = { ...timer, ...patch }
  localStorage.setItem(STORAGE_KEY, JSON.stringify(timer))
}

const act = (repaint, patch, ...focus) => {
  change(patch)
  if (!timer.run) seen = null
  focusOn = focus
  document.activeElement?.blur()
  if ('run' in patch) syncAlarm()
  repaint()
}

const findFocus = (key) => document.querySelector(`[data-focus="${key}"]`)

const applyFocus = () => {
  focusOn.map(findFocus).find(Boolean)?.focus({ preventScroll: true })
  focusOn = []
}

const button = (label, key, onclick, props = {}) => h('button', { type: 'button', 'data-focus': key, onclick, ...props }, label)

const minutesInput = (props) => h('input', { inputmode: 'numeric', maxlength: 3, autocomplete: 'off', ...props })

const soundOption = () => h('div', null,
  h('label', { class: 'check' },
    h('input', {
      type: 'checkbox', checked: timer.sound, 'data-focus': 'timer-sound',
      onchange: async (event) => {
        change({ sound: event.currentTarget.checked })
        bookAlarm()
        if (!timer.sound) return
        await alarm.unlock().catch((error) => console.error(error))
        alarm.test()
        bookAlarm()
      },
    }),
    h('span', null, '끝날 때 소리')),
  h('p', { class: 'late', 'data-sound-hint': true, hidden: true }, '소리를 켜려면 화면을 한 번 눌러 주세요.'))

const start = (repaint) => {
  const steps = stepsOf(timer)
  if (steps) return act(repaint, { run: startRun(steps, Date.now()) }, 'timer-toggle')
  if (timer.mode === 'meeting' && !timer.items.length) return toast('안건을 하나 이상 넣어 주세요.', true)
  const wrong = timer.items.find((item) => !toMs(item.minutes))
  toast(`시간은 1분부터 ${MINUTES_MAX}분까지 넣어 주세요.`, true)
  return findFocus(timer.mode === 'talk' ? 'timer-talk' : `timer-minutes-${wrong.id}`)?.focus()
}

const totalText = () => {
  const steps = stepsOf(timer)
  return steps ? `전체 ${steps.reduce((total, { ms }) => total + ms, 0) / MINUTE_MS}분` : '전체 시간은 안건 시간을 모두 넣으면 나와요.'
}

const meetingSetup = (repaint) => {
  const total = h('p', { class: 'muted' }, totalText())
  const edit = (id, key) => (event) => {
    const { value } = event.currentTarget
    change({ items: timer.items.map((item) => (item.id === id ? { ...item, [key]: value } : item)) })
    total.textContent = totalText()
  }
  const add = () => {
    if (timer.items.length >= ITEMS_MAX) return toast(`안건은 ${ITEMS_MAX}개까지 넣을 수 있어요.`, true)
    const id = crypto.randomUUID()
    return act(repaint, { items: [...timer.items, { id, title: '', minutes: '10' }] }, `timer-title-${id}`)
  }
  const remove = (id) => act(repaint, { items: timer.items.filter((item) => item.id !== id) }, 'timer-add')
  return [
    h('ol', { class: 'agenda' }, timer.items.map(({ id, title, minutes }, index) => {
      const name = `안건 ${index + 1}`
      return h('li', null,
        h('input', { 'aria-label': `${name} 이름`, placeholder: name, maxlength: TITLE_MAX, value: title, 'data-focus': `timer-title-${id}`, oninput: edit(id, 'title') }),
        minutesInput({ 'aria-label': `${name} 시간(분)`, value: minutes, 'data-focus': `timer-minutes-${id}`, oninput: edit(id, 'minutes') }),
        h('span', { 'aria-hidden': 'true' }, '분'),
        button('삭제', `timer-remove-${id}`, () => remove(id), { class: 'plain', 'aria-label': `${name} 삭제` }))
    })),
    h('div', { class: 'agenda-foot' }, button('안건 추가', 'timer-add', add), total),
  ]
}

const talkSetup = (repaint) => [
  h('div', { class: 'actions', role: 'group', 'aria-label': '발표 시간 고르기' }, TALK_PRESETS.map((minutes) =>
    button(`${minutes}분`, `timer-preset-${minutes}`, () => act(repaint, { talkMinutes: minutes }, `timer-preset-${minutes}`),
      { 'aria-pressed': String(timer.talkMinutes === minutes) }))),
  h('div', { class: 'talk-minutes' }, field('발표 시간(분)', minutesInput({
    value: timer.talkMinutes, 'data-focus': 'timer-talk',
    oninput: (event) => {
      change({ talkMinutes: event.currentTarget.value })
      TALK_PRESETS.forEach((minutes) => findFocus(`timer-preset-${minutes}`)?.setAttribute('aria-pressed', String(timer.talkMinutes === minutes)))
    },
  }))),
]

const setup = (repaint) => {
  const mode = (label, name) => button(label, `timer-mode-${name}`, () => act(repaint, { mode: name }, `timer-mode-${name}`),
    { 'aria-pressed': String(timer.mode === name) })
  return h('section', { class: 'timer', 'aria-label': '타이머 준비' },
    h('div', { class: 'actions', role: 'group', 'aria-label': '무엇을 잴까요' }, mode('회의', 'meeting'), mode('발표 연습', 'talk')),
    timer.mode === 'talk' ? talkSetup(repaint) : meetingSetup(repaint),
    button('시작', 'timer-start', () => start(repaint), { class: 'primary' }),
    soundOption())
}

const agendaState = (run, index) => {
  if (index < run.index) return `${spentText(run.spent[index])} 씀`
  return index === run.index ? '지금' : ''
}

const agendaProgress = (run) => h('ol', { class: 'agenda-progress' }, run.steps.map(({ title, ms }, index) =>
  h('li', { 'aria-current': index === run.index ? 'step' : null, class: index < run.index ? 'passed' : null },
    h('span', null, title), h('small', null, `${ms / MINUTE_MS}분`), h('small', null, agendaState(run, index)))))

const running = (run, repaint) => {
  const many = run.steps.length > 1
  const move = (make, ...focus) => () => act(repaint, { run: make(timer.run, Date.now()) }, ...focus, 'timer-toggle')
  const paused = run.since === null
  return h('section', { class: 'timer', 'aria-label': '타이머 진행' },
    h('div', { class: 'timer-now' },
      many && h('p', { class: 'muted' }, `안건 ${run.index + 1}/${run.steps.length}`),
      h('h2', null, run.steps[run.index].title),
      h('div', { class: 'clock', role: 'timer', 'data-clock': true }),
      h('p', { class: 'timer-note', 'data-note': true })),
    h('div', { class: 'actions' },
      button(paused ? '계속' : '일시정지', 'timer-toggle', move(paused ? resume : pause), { class: 'primary' }),
      button('1분 추가', 'timer-more', move((now) => addTime(now, MINUTE_MS), 'timer-more')),
      run.index < run.steps.length - 1 && button('다음 안건', 'timer-next', move(next, 'timer-next')),
      run.index > 0 && button('이전 안건', 'timer-back', move(back, 'timer-back')),
      button('끝내기', 'timer-finish', move(finish, 'timer-result'), { class: 'plain' })),
    many && agendaProgress(run),
    soundOption())
}

const result = (run, repaint) => {
  const row = (title, planned, spent) => h('tr', null, h('th', { scope: 'row' }, title), h('td', null, planned), h('td', null, spent))
  const total = (numbers) => spentText(numbers.reduce((all, ms) => all + ms, 0))
  return h('section', { class: 'timer', 'aria-label': '타이머 결과' },
    h('h2', { tabindex: '-1', 'data-focus': 'timer-result' }, '끝났어요'),
    h('table', { class: 'timer-result' },
      h('thead', null, h('tr', null, ['안건', '계획', '실제'].map((name) => h('th', { scope: 'col' }, name)))),
      h('tbody', null,
        run.steps.map(({ title, ms }, index) => row(title, spentText(ms), index in run.spent ? spentText(run.spent[index]) : '안 함')),
        run.steps.length > 1 && row('전체', total(run.steps.map(({ ms }) => ms)), total(run.spent)))),
    h('div', { class: 'actions' },
      button('새로 준비하기', 'timer-new', () => act(repaint, { run: null }, 'timer-start'), { class: 'primary' }),
      button('이어서 하기', 'timer-reopen', () => act(repaint, { run: back(timer.run, Date.now()) }, 'timer-toggle'))))
}

const body = (repaint) => {
  if (!timer.run) return setup(repaint)
  return timer.run.done ? result(timer.run, repaint) : running(timer.run, repaint)
}

export const render = (root, { repaint }) => {
  root.replaceChildren(h('h1', null, '타이머'), body(repaint))
  tick()
  applyFocus()
}

// 다른 메뉴에서도 남은 시간이 보이게 위쪽에 둔다.
export const badge = () => {
  const { run } = timer
  if (!run || run.done) return null
  const { left, phase } = statusOf(run, Date.now())
  return h('a', { href: '#timer', class: 'timer-badge', 'data-focus': 'timer-badge' },
    h('span', { class: 'label' }, run.since === null ? '멈춤 ' : '타이머 '), h('b', { 'data-clock': true, 'data-phase': phase }, clockText(left)),
    h('span', { class: 'late', 'data-sound-hint': true, hidden: true }, ' · 소리 꺼짐'),
    h('span', { class: 'sr-only' }, ' 타이머 보기'))
}

export const reset = () => {
  timer = DEFAULT_TIMER
  seen = null
  localStorage.removeItem(STORAGE_KEY)
  bookAlarm()
}

export const startClock = (repaint) => {
  setInterval(tick, TICK_MS)
  // 새로고침하면 소리 허락이 풀린다. 다음에 누를 때 다시 켠다.
  window.addEventListener('click', () => { if (needsSound() && !alarm.ready()) syncAlarm() })
  window.addEventListener('storage', ({ key, newValue }) => {
    if (key !== STORAGE_KEY && key !== null) return
    timer = parseTimer(newValue)
    seen = null
    bookAlarm()
    repaint()
  })
}
