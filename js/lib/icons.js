const SVG = 'http://www.w3.org/2000/svg'
const PATHS = {
  home: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z',
  tasks: 'M4 4h16v16H4z M8 12l3 3 5-6',
  scrum: 'M4 5h16v14H4z M4 10h16 M10 10v9',
  schedule: 'M4 6h16v14H4z M4 11h16 M8 3v5 M16 3v5',
  timer: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z M12 7v5l3 2',
  links: 'M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1 M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1',
  settings: 'M4 7h9 M17 7h3 M13 7a2 2 0 1 0 4 0 2 2 0 1 0-4 0z M4 17h3 M11 17h9 M7 17a2 2 0 1 0 4 0 2 2 0 1 0-4 0z',
  more: 'M5 12h.01 M12 12h.01 M19 12h.01',
  fold: 'M15 6l-6 6 6 6',
}

// 뜻은 옆의 글자가 전하므로 화면 낭독기에서는 감춘다.
export const icon = (name) => {
  const svg = document.createElementNS(SVG, 'svg')
  const path = document.createElementNS(SVG, 'path')
  svg.setAttribute('viewBox', '0 0 24 24')
  svg.setAttribute('aria-hidden', 'true')
  svg.setAttribute('class', `icon icon-${name}`)
  path.setAttribute('d', PATHS[name])
  svg.append(path)
  return svg
}
