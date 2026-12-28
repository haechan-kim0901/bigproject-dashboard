import { field, h, toast } from '../lib/dom.js'
import { changedNames, formValues, pick } from '../lib/drafts.js'

export const NAME_MAX = 30
const NAME_MESSAGE = `이름을 ${NAME_MAX}자 안으로 입력해 주세요.`

const teamForm = ({ data, save, store }) => {
  const onsubmit = (event) => {
    event.preventDefault()
    const form = event.currentTarget
    const team_name = formValues(form).team_name.trim()
    if (!team_name) return toast('조 이름을 입력해 주세요.', true)
    return save(() => store.update('settings', data.settings.id, { team_name }), { form, message: '저장했어요.' })
  }
  return h('form', { class: 'inline', onsubmit },
    field('조 이름', h('input', { name: 'team_name', maxlength: NAME_MAX, 'data-key': 'team-name', value: data.settings.team_name })),
    h('button', { 'aria-label': '조 이름 저장' }, '저장'))
}

const memberForm = (member, { me, save, store }) => {
  const onsubmit = (event) => {
    event.preventDefault()
    const form = event.currentTarget
    const values = formValues(form)
    const value = { name: values.name.trim(), role: values.role.trim() }
    if (!value.name) return toast(NAME_MESSAGE, true)
    const patch = pick(value, changedNames(form))
    if (!Object.keys(patch).length) return toast('바뀐 내용이 없어요.')
    return save(() => store.update('members', member.id, patch), { form, message: '저장했어요.' })
  }
  const remove = () => {
    const self = member.id === me.id ? ' 지금 쓰고 있는 이름이에요.' : ''
    if (!confirm(`${member.name}을(를) 조원에서 삭제할까요?${self} 맡은 할 일은 담당자 없이 남아요.`)) return
    save(() => store.remove('members', member.id))
  }
  return h('form', { onsubmit }, h('fieldset', { class: 'member', 'aria-label': member.name },
    field('이름', h('input', { name: 'name', maxlength: NAME_MAX, 'data-key': `member-${member.id}-name`, value: member.name })),
    field('역할', h('input', { name: 'role', maxlength: NAME_MAX, 'data-key': `member-${member.id}-role`, value: member.role })),
    h('button', null, '저장'),
    h('button', { type: 'button', class: 'plain', onclick: remove }, '삭제')))
}

const addMemberForm = ({ data, save, store }) => {
  const onsubmit = (event) => {
    event.preventDefault()
    const form = event.currentTarget
    const name = formValues(form).name.trim()
    if (!name) return toast(NAME_MESSAGE, true)
    const sort = Math.max(0, ...data.members.map((item) => item.sort)) + 1
    return save(() => store.insert('members', { name, sort }), { form, resetKeys: ['new-member'] })
  }
  return h('form', { class: 'inline', onsubmit },
    field('새 조원 이름', h('input', { name: 'name', maxlength: NAME_MAX, 'data-key': 'new-member' })),
    h('button', null, '조원 추가'))
}

export const render = (root, context) => {
  const { data, me, changeMember, signOut } = context
  root.replaceChildren(
    h('h1', null, '설정'),
    h('section', null, teamForm(context)),
    h('section', { class: 'members', 'aria-labelledby': 'h-members' },
      h('h2', { id: 'h-members' }, '조원'),
      [...data.members].sort((a, b) => a.sort - b.sort).map((member) => memberForm(member, context)),
      addMemberForm(context)),
    h('section', { 'aria-labelledby': 'h-device' },
      h('h2', { id: 'h-device' }, '이 기기'),
      h('p', { class: 'muted' }, `${me.name}(으)로 쓰고 있어요.`),
      h('div', { class: 'actions' },
        h('button', { type: 'button', onclick: changeMember }, '다른 이름 고르기'),
        h('button', { type: 'button', onclick: signOut }, '이 기기에서 나가기'))))
}
