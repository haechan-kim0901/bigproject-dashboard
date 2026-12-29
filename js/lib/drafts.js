// data-key가 있는 입력칸은 화면을 다시 그려도 쓰던 내용과 커서를 유지한다.
const drafts = new Map()
const suggested = new Map() // 직접 쓰지 않고 자동으로 채운 글

const fieldsIn = (root) => [...root.querySelectorAll('[data-key]')]
const findField = (root, key) => fieldsIn(root).find((node) => node.dataset.key === key)

export const isDirty = (node) => node.value !== node.dataset.initial

export const suggest = (node, text) => {
  node.value = text
  suggested.set(node.dataset.key, text)
}

// 자동으로 채운 글은 그사이 조원이 직접 쓴 글에 양보한다.
const givesWay = (key, text, stored) => suggested.get(key) === text && Boolean(stored.trim())

// 지금 저장하거나 복사할 글. stored는 저장소의 최신 글이다.
export const currentText = (node, stored) =>
  (!isDirty(node) || givesWay(node.dataset.key, node.value, stored) ? stored : node.value)

export const collectDrafts = (root) => fieldsIn(root).forEach((node) => {
  if (isDirty(node)) drafts.set(node.dataset.key, node.value)
  else drafts.delete(node.dataset.key)
})

export const restoreDrafts = (root) => fieldsIn(root).forEach((node) => {
  const { key } = node.dataset
  node.dataset.initial = node.value
  if (!drafts.has(key)) return
  if (givesWay(key, drafts.get(key), node.value)) drafts.delete(key)
  else node.value = drafts.get(key)
})

// 처음 값으로 되돌리면 다음에 화면을 그릴 때 쓰던 내용에서 빠진다.
export const revertFields = (form) => fieldsIn(form).forEach((node) => { node.value = node.dataset.initial })

export const dropDraft = (key) => drafts.delete(key)

export const clearAllDrafts = () => {
  drafts.clear()
  suggested.clear()
}

export const hasDraft = (root, prefix) => {
  collectDrafts(root)
  return [...drafts.keys()].some((key) => key.startsWith(prefix))
}

export const snapshot = (form) => new Map(fieldsIn(form).map((node) => [node.dataset.key, node.value]))

// 저장된 값은 쓰던 내용에서 뺀다. 저장하는 사이 더 고친 칸은 그대로 둔다.
export const settle = (root, submitted) => submitted.forEach((value, key) => {
  if (drafts.get(key) === value) drafts.delete(key)
  const node = findField(root, key)
  if (node?.value === value) node.dataset.initial = value
})

export const clearFields = (root, submitted, keys) => new Map(keys.map((key) => {
  drafts.delete(key)
  const node = findField(root, key)
  if (node) node.value = ''
  return [key, submitted.get(key)]
}))

// 그사이 새로 쓴 글이 있으면 덮어쓰지 않는다.
export const refillFields = (root, cleared) => cleared.forEach((value, key) => {
  const node = findField(root, key)
  if (node && !node.value) node.value = value
  else if (!node && !drafts.has(key) && value) drafts.set(key, value)
})

export const formValues = (form) =>
  Object.fromEntries([...form.querySelectorAll('[name]')].map((node) => [node.name, node.value]))

// 내가 고친 칸만 저장해야 그사이 다른 조원이 고친 칸을 되돌리지 않는다.
export const changedNames = (form) =>
  [...form.querySelectorAll('[name]')].filter(isDirty).map((node) => node.name)

export const pick = (source, names) => Object.fromEntries(names.map((name) => [name, source[name]]))

export const captureFocus = (root) => {
  const node = document.activeElement
  if (!root.contains(node)) return null
  const { key, focus } = node.dataset
  const hasCaret = typeof node.selectionStart === 'number'
  return { key, focus, caret: hasCaret ? [node.selectionStart, node.selectionEnd] : null }
}

export const restoreFocus = (root, saved) => {
  if (!saved?.key && !saved?.focus) return
  const node = saved.key
    ? findField(root, saved.key)
    : [...root.querySelectorAll('[data-focus]')].find((item) => item.dataset.focus === saved.focus)
  if (!node) return
  node.focus({ preventScroll: true })
  if (saved.caret) node.setSelectionRange(...saved.caret)
}
