import { h } from '../lib/dom.js'

export const NO_ASSIGNEE = '담당자 없음'

export const memberName = (members, id) => members.find((member) => member.id === id)?.name ?? NO_ASSIGNEE

export const memberOptions = (members) => [['', NO_ASSIGNEE], ...members.map(({ id, name }) => [id, name])]

const deliverableItem = (item, { save, store }) => h('li', null, h('label', { class: 'check' },
  h('input', {
    type: 'checkbox',
    checked: item.done,
    'data-focus': `deliverable-${item.id}`,
    onchange: (event) => {
      const done = event.currentTarget.checked
      save(() => store.update('deliverables', item.id, { done }))
    },
  }),
  h('span', null, item.title),
  item.optional && h('small', null, '선택')))

export const deliverableList = ({ data, weekNo, save, store }) => h('ul', { class: 'checks' },
  data.deliverables
    .filter((item) => item.week_no === weekNo)
    .sort((a, b) => a.sort - b.sort)
    .map((item) => deliverableItem(item, { save, store })))
