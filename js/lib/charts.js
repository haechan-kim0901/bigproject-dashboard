import { h, svg } from './dom.js'
import { shortDate } from './schedule.js'

const RADIUS = 42
const LENGTH = 2 * Math.PI * RADIUS
const AXIS_STEPS = 3
const NEARLY = 95 // 둥근 끝이 맞닿아 다 끝난 것처럼 보이기 시작하는 비율
const WIDTH = 100
const HEIGHT = 60

// 하나라도 남으면 100%로 올리지 않는다.
export const percent = (done, total) => (total ? Math.floor((done * 100) / total) : 0)

export const axisOf = (counts) => {
  const step = Math.max(1, Math.ceil(Math.max(0, ...counts) / AXIS_STEPS))
  return Array.from({ length: AXIS_STEPS + 1 }, (_, index) => (AXIS_STEPS - index) * step)
}

export const donut = ({ name, done, total, value, tone }) => {
  const rate = percent(done, total)
  const ring = { cx: 52, cy: 52, r: RADIUS }
  return svg('svg', { class: `donut ${tone}`, viewBox: '0 0 104 104', role: 'img', 'aria-label': `${name} ${total}건 중 ${done}건 완료, ${rate}%` },
    svg('circle', { class: 'track', ...ring }),
    done > 0 && svg('circle', { class: rate >= NEARLY && done < total ? 'arc flat' : 'arc', ...ring, 'stroke-dasharray': `${(LENGTH * done) / total} ${LENGTH}`, transform: 'rotate(-90 52 52)' }),
    svg('text', { x: 52, y: 45 }, '완료'),
    svg('text', { class: 'value', x: 52, y: 67 }, value))
}

// 그림은 칸에 맞춰 늘어나고, 글자는 늘어나지 않게 HTML로 둔다.
export const lineChart = (name, days) => {
  const axis = axisOf(days.map(({ count }) => count))
  const slot = WIDTH / days.length
  const yOf = (count) => HEIGHT - (count / axis[0]) * HEIGHT
  const points = days.map(({ count }, index) => [(index + 0.5) * slot, yOf(count)])
  const line = `M${points.map((point) => point.join(' ')).join('L')}`
  const label = days.map(({ date, count }) => `${shortDate(date)} ${count}건`).join(', ')
  return h('div', { class: 'chart' },
    h('div', { class: 'chart-y', 'aria-hidden': 'true' }, axis.map((count) => h('span', null, String(count)))),
    svg('svg', { viewBox: `0 0 ${WIDTH} ${HEIGHT}`, preserveAspectRatio: 'none', role: 'img', 'aria-label': `${name}: ${label}` },
      axis.map((count) => svg('path', { class: 'grid', d: `M0 ${yOf(count)}H${WIDTH}` })),
      svg('path', { class: 'area', d: `${line}V${HEIGHT}H${points[0][0]}Z` }),
      svg('path', { class: 'line', d: line }),
      points.map(([x, y]) => svg('path', { class: 'dot', d: `M${x} ${y}h.001` })),
      days.map(({ date, count }, index) => svg('rect', { class: 'hit', x: index * slot, y: 0, width: slot, height: HEIGHT }, svg('title', null, `${shortDate(date)} ${count}건`)))),
    h('div', { class: 'chart-x', 'aria-hidden': 'true' }, days.map(({ date }) => h('span', null, shortDate(date)))))
}
