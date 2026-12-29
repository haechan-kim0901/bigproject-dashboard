import { SERVICE_NAME } from '../lib/brand.js'
import { h } from '../lib/dom.js'
import { icon } from '../lib/icons.js'

const FOLD_KEY = 'dashboard.sidebar'
const FOLDED = 'folded'
const EXTRA = ['timer', 'links', 'settings'] // 휴대폰에서는 '더보기'에 넣는 메뉴

let moreOpen = false
let folded = localStorage.getItem(FOLD_KEY) === FOLDED

const setMore = (top, open) => {
  moreOpen = open
  top.classList.toggle('more-open', open)
  top.querySelector('.more')?.setAttribute('aria-expanded', String(open))
}

const foldLabel = () => (folded ? '메뉴 펼치기' : '메뉴 접기')

const foldButton = (top) => h('button', {
  type: 'button', class: 'plain fold', 'data-focus': 'nav-fold', title: foldLabel(),
  onclick: (event) => {
    folded = !folded
    localStorage.setItem(FOLD_KEY, folded ? FOLDED : '')
    top.classList.toggle('slim', folded)
    event.currentTarget.title = foldLabel()
    top.querySelectorAll('nav a').forEach((node) => { node.title = folded ? node.querySelector('.label').textContent : '' })
    event.currentTarget.querySelector('.label').textContent = foldLabel()
  },
}, icon('fold'), h('span', { class: 'label' }, foldLabel()))

const drawMenu = (top, { route, mine }) => {
  const item = (name, label, count = 0) => h('a', {
    href: `#${name}`, title: folded ? label : null, 'data-focus': `nav-${name}`, 'aria-current': name === route ? 'page' : null,
    'aria-description': count > 0 ? `내게 남은 일 ${count}개` : null,
    onclick: () => setMore(top, false),
  }, icon(name), h('span', { class: 'label' }, label), count > 0 && h('span', { class: 'count', 'aria-hidden': 'true' }, String(count)))
  const group = (name, label, ...items) => h('div', { class: `group ${name}`, role: 'group', 'aria-label': label }, h('p', { 'aria-hidden': 'true' }, label), items)
  return h('nav', { 'aria-label': '메뉴' },
    item('home', '홈'),
    group('work', '업무', item('tasks', '할 일', mine), item('scrum', '스크럼'), item('schedule', '일정')),
    h('button', {
      type: 'button', class: EXTRA.includes(route) ? 'more current' : 'more', 'data-focus': 'nav-more', 'aria-expanded': String(moreOpen),
      onclick: () => setMore(top, !moreOpen),
    }, icon('more'), h('span', { class: 'label' }, '더보기')),
    group('tools', '도구', item('timer', '타이머'), item('links', '자료 링크'), item('settings', '설정')))
}

export const hideShell = (top) => {
  top.hidden = true
  setMore(top, false)
  top.replaceChildren()
}

// 화면을 다시 그려도 메뉴에 둔 커서를 유지한다.
export const drawShell = (top, { route, team, me, mine, badge }) => {
  const focused = top.contains(document.activeElement) ? document.activeElement.dataset.focus : null
  top.hidden = false
  top.classList.toggle('slim', folded)
  top.replaceChildren(
    h('div', { class: 'who' }, h('b', null, SERVICE_NAME), h('span', { title: `${team} · ${me}` }, `${team} · ${me}`)),
    ...(badge ? [badge] : []),
    drawMenu(top, { route, mine }),
    foldButton(top))
  if (focused) top.querySelector(`[data-focus="${focused}"]`)?.focus({ preventScroll: true })
}

export const startShell = (top) => {
  document.addEventListener('click', ({ target }) => {
    if (moreOpen && !target.closest?.('nav')) setMore(top, false)
  })
  document.addEventListener('keydown', ({ key }) => {
    if (key !== 'Escape' || !moreOpen) return
    setMore(top, false)
    top.querySelector('.more').focus()
  })
}
