import { SERVICE_NAME } from '../lib/brand.js'
import { field, h } from '../lib/dom.js'

const codeForm = ({ notice, signIn }) => {
  const input = h('input', { type: 'password', autocomplete: 'current-password', required: true })
  const message = h('p', { class: 'form-error', role: 'alert' }, notice)
  const button = h('button', { class: 'primary' }, '들어가기')
  const onsubmit = async (event) => {
    event.preventDefault()
    button.disabled = true
    message.textContent = ''
    const problem = await signIn(input.value)
    button.disabled = false
    if (problem) message.textContent = problem
  }
  return h('form', { onsubmit }, field('팀 코드', input), message, button)
}

export const renderSignIn = (root, context) => root.replaceChildren(
  h('section', { class: 'gate' },
    h('h1', null, SERVICE_NAME),
    h('p', null, context.demo ? '예시 화면이에요. 팀 코드에 demo를 넣어 주세요.' : '조원에게 받은 팀 코드를 넣어 주세요.'),
    codeForm(context)))

export const renderNamePicker = (root, { data, chooseMember, addMember }) => {
  const input = h('input', { 'data-key': 'gate-name', maxlength: 30 })
  const onsubmit = (event) => {
    event.preventDefault()
    addMember(event.currentTarget, input.value)
  }
  root.replaceChildren(h('section', { class: 'gate' },
    h('h1', null, '누구신가요?'),
    h('div', { class: 'names' }, data.members.map((member) =>
      h('button', { type: 'button', onclick: () => chooseMember(member.id) }, member.name))),
    h('form', { onsubmit },
      field(data.members.length ? '목록에 없다면 이름 추가' : '이름', input),
      h('button', null, '추가'))))
}

export const renderConnecting = (root, { retry }) => root.replaceChildren(
  h('section', { class: 'gate' },
    h('h1', null, '연결하고 있어요'),
    h('p', null, '연결되지 않으면 자동으로 다시 시도합니다.'),
    h('button', { type: 'button', onclick: retry }, '지금 다시 시도')))

export const renderNotConnected = (root) => root.replaceChildren(
  h('section', { class: 'gate' },
    h('h1', null, SERVICE_NAME),
    h('p', null, '아직 온라인 저장소가 연결되지 않았어요.'),
    h('a', { class: 'button primary', href: '?demo=1' }, '예시 화면 보기')))
