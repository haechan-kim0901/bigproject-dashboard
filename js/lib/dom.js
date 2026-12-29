const TOAST_MS = 5000
const SVG = 'http://www.w3.org/2000/svg'
let toastTimer

const setProp = (node, name, value) => {
  if (value === null || value === undefined || value === false) return
  if (name.startsWith('on')) node.addEventListener(name.slice(2), value)
  else if (name === 'class') node.className = value
  else if (name === 'checked') node.checked = true
  else node.setAttribute(name, value === true ? '' : value)
}

// 글자는 항상 텍스트 노드로 들어가므로 사용자가 쓴 HTML이 실행되지 않는다.
export const h = (tag, props, ...children) => {
  const { value, ...rest } = props ?? {}
  const node = document.createElement(tag)
  Object.entries(rest).forEach(([name, item]) => setProp(node, name, item))
  node.append(...children.flat().filter((child) => child !== null && child !== undefined && child !== false))
  if (value !== undefined) {
    if (tag === 'option') node.setAttribute('value', value)
    else node.value = value ?? ''
  }
  return node
}

export const svg = (tag, attributes, ...children) => {
  const node = document.createElementNS(SVG, tag)
  Object.entries(attributes ?? {}).forEach(([name, value]) => node.setAttribute(name, value))
  node.append(...children.flat().filter(Boolean))
  return node
}

export const field = (label, control) => h('label', { class: 'field' }, h('span', null, label), control)

export const select = (props, options) =>
  h('select', props, options.map(([value, label]) => h('option', { value }, label)))

export const toast = (message, isError = false) => {
  const box = document.getElementById('toast')
  clearTimeout(toastTimer)
  box.className = isError ? 'show error' : 'show'
  box.textContent = message
  toastTimer = setTimeout(() => { box.className = ''; box.textContent = '' }, TOAST_MS)
}
