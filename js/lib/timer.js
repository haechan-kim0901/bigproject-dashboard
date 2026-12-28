// 타이머 계산. 시각은 모두 밀리초이고, 남은 시간은 시작 시각에서 매번 새로 계산한다.
export const MINUTE_MS = 60_000
export const MINUTES_MAX = 180
export const ITEMS_MAX = 20
export const TITLE_MAX = 60
const SECOND_MS = 1_000
const TALK_TITLE = '발표 연습'

export const DEFAULT_TIMER = {
  mode: 'meeting',
  items: [
    { id: 'a', title: '지난주 한 일', minutes: '10' },
    { id: 'b', title: '막힌 일 나누기', minutes: '10' },
    { id: 'c', title: '다음 할 일 정하기', minutes: '10' },
  ],
  talkMinutes: '5',
  sound: true,
  run: null,
}

// 적은 시간이 잘못되면 null
export const toMs = (minutes) => {
  const value = /^\d+$/.test(minutes.trim()) ? Number(minutes) : 0
  return value >= 1 && value <= MINUTES_MAX ? value * MINUTE_MS : null
}

export const titleOf = (item, index) => item.title.trim() || `안건 ${index + 1}`

export const stepsOf = ({ mode, items, talkMinutes }) => {
  const steps = mode === 'talk'
    ? [{ title: TALK_TITLE, ms: toMs(talkMinutes) }]
    : items.map((item, index) => ({ title: titleOf(item, index), ms: toMs(item.minutes) }))
  return steps.length && steps.every(({ ms }) => ms) ? steps : null
}

// since: 재기 시작한 시각(멈추면 null), used: 그 전까지 쓴 시간, spent: 끝난 안건마다 쓴 시간
export const startRun = (steps, now) => ({
  steps: steps.map((step) => ({ ...step, extra: 0 })), index: 0, since: now, used: 0, spent: [], done: false,
})

const elapsed = ({ since, used }, now) => used + (since === null ? 0 : Math.max(0, now - since))

export const pause = (run, now) => (run.since === null ? run : { ...run, since: null, used: elapsed(run, now) })
export const resume = (run, now) => (run.since === null ? { ...run, since: now } : run)

export const addTime = (run, ms) => ({
  ...run, steps: run.steps.map((step, index) => (index === run.index ? { ...step, extra: step.extra + ms } : step)),
})

export const finish = (run, now) => ({ ...run, since: null, used: 0, spent: [...run.spent, elapsed(run, now)], done: true })

export const next = (run, now) => (run.index === run.steps.length - 1 ? finish(run, now) : {
  ...run, index: run.index + 1, since: run.since === null ? null : now, used: 0, spent: [...run.spent, elapsed(run, now)],
})

// 끝낸 뒤에는 마지막 안건을 멈춘 채 다시 열고, 재는 중에는 이전 안건으로 돌아간다.
export const back = (run, now) => {
  const spent = run.spent.slice(0, -1)
  if (run.done) return { ...run, spent, used: run.spent.at(-1), done: false }
  if (!run.index) return run
  return { ...run, index: run.index - 1, spent, used: run.spent.at(-1) + elapsed(run, now), since: run.since === null ? null : now }
}

const phaseOf = (left, whole) => {
  if (left <= 0) return 'over'
  return left <= Math.min(MINUTE_MS, whole / 2) ? 'soon' : 'ok'
}

const sum = (numbers) => numbers.reduce((total, number) => total + number, 0)

// late: 처음 계획보다 늦은 시간. 빠르면 음수
export const statusOf = (run, now) => {
  const { ms, extra } = run.steps[run.index]
  const passed = elapsed(run, now)
  const left = ms + extra - passed
  const late = sum(run.spent.map((spent, index) => spent - run.steps[index].ms)) + Math.max(0, passed - ms)
  return { left, phase: phaseOf(left, ms + extra), late }
}

const minuteSecond = (seconds) =>
  [Math.floor(seconds / 60), seconds % 60].map((part) => String(part).padStart(2, '0')).join(':')

export const spentText = (ms) => minuteSecond(Math.floor(ms / SECOND_MS))
export const clockText = (left) => (left < 0 ? `+${spentText(-left)}` : minuteSecond(Math.ceil(left / SECOND_MS)))

export const lateText = (late) => {
  const minutes = Math.floor(Math.abs(late) / MINUTE_MS)
  if (!minutes) return '예정대로'
  return `예정보다 ${minutes}분 ${late > 0 ? '늦음' : '빠름'}`
}

const isText = (value) => typeof value === 'string'
const isTime = (value) => Number.isFinite(value) && value >= 0
const validItem = (item) => isText(item?.id) && isText(item.title) && isText(item.minutes)
const validStep = (step) => isText(step?.title) && isTime(step.ms) && isTime(step.extra)

const validRun = (run) => Array.isArray(run?.steps) && run.steps.every(validStep)
  && Number.isInteger(run.index) && run.index >= 0 && run.index < run.steps.length
  && (run.since === null || isTime(run.since)) && isTime(run.used) && typeof run.done === 'boolean'
  && Array.isArray(run.spent) && run.spent.every(isTime) && run.spent.length === run.index + (run.done ? 1 : 0)

const readJson = (text) => {
  try {
    return JSON.parse(text)
  } catch {
    return null
  }
}

// 브라우저에 남긴 내용은 깨졌을 수 있어서 모양을 확인하고 쓴다.
export const parseTimer = (text) => {
  const saved = readJson(text)
  if (!Array.isArray(saved?.items) || !saved.items.every(validItem)) return DEFAULT_TIMER
  return {
    mode: saved.mode === 'talk' ? 'talk' : 'meeting',
    items: saved.items.slice(0, ITEMS_MAX),
    talkMinutes: isText(saved.talkMinutes) ? saved.talkMinutes : DEFAULT_TIMER.talkMinutes,
    sound: saved.sound !== false,
    run: validRun(saved.run) ? saved.run : null,
  }
}
