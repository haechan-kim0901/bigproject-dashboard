export const CATEGORIES = ['기사', '논문', '보고서', '데이터', '사이트', '회의·발표', '기타']

const TITLE_MAX = 200
const URL_MAX = 2000

export const isWebUrl = (url) => /^https?:\/\//i.test(url) && URL.canParse(url)

export const hostOf = (url) => new URL(url).host.replace(/^www\./, '')

export const validateLink = (input) => {
  const title = (input.title ?? '').trim()
  const url = (input.url ?? '').trim()
  if (!isWebUrl(url)) return { ok: false, message: 'http 또는 https로 시작하는 주소를 넣어 주세요.' }
  if (url.length > URL_MAX) return { ok: false, message: `주소가 너무 길어요. ${URL_MAX}자까지 넣을 수 있어요.` }
  if (title.length > TITLE_MAX) return { ok: false, message: `제목은 ${TITLE_MAX}자까지 입력할 수 있어요.` }
  if (!input.category) return { ok: false, message: '자료 종류를 골라 주세요.' }
  return { ok: true, value: { title: title || url.slice(0, TITLE_MAX), url, category: input.category } }
}
