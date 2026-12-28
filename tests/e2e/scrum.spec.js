import { expect, test } from '@playwright/test'
import { enter, go } from './helpers.js'

const FIELD = '데이터 수집 및 분석'
const cell = (page, field, name) => page.getByRole('group', { name: field, exact: true }).getByLabel(name)
const saveAll = async (page) => {
  await page.getByRole('button', { name: '저장', exact: true }).click()
  await expect(page.getByText('저장했어요.')).toBeVisible()
}
const saved = (page, field, week = 1) => page.evaluate(async ([name, no]) => {
  const { scrum_entries } = await window.__store.loadAll()
  return scrum_entries.find((item) => item.week_no === no && item.field === name)
}, [field, week])

test.beforeEach(async ({ page }) => {
  await enter(page)
  await go(page, '스크럼')
})

test('이번 주차가 먼저 열리고 적은 내용이 유지된다', async ({ page }) => {
  await expect(page.getByRole('button', { name: '1주차' })).toHaveAttribute('aria-pressed', 'true')
  await cell(page, FIELD, '이번 주 한 일').fill('- 자료 찾기')
  await cell(page, '기타', '차주 계획').fill('- 회의')
  await saveAll(page)
  await go(page, '홈')
  await go(page, '스크럼')
  await expect(cell(page, FIELD, '이번 주 한 일')).toHaveValue('- 자료 찾기')
  expect((await saved(page, '기타')).next_text).toBe('- 회의')
})

test('다른 주차를 봐도 쓰던 글이 남는다', async ({ page }) => {
  await cell(page, FIELD, '이번 주 한 일').fill('쓰던 글')
  await page.getByRole('button', { name: '8주차' }).click()
  await expect(page.getByRole('group', { name: '발표회 준비' })).toBeVisible()
  await expect(page.getByLabel('이슈사항')).toHaveCount(0)
  await page.getByRole('button', { name: '1주차' }).click()
  await expect(cell(page, FIELD, '이번 주 한 일')).toHaveValue('쓰던 글')
})

test('할 일에서 불러온 뒤 저장한다', async ({ page }) => {
  await page.evaluate(() => window.__store.insert('tasks', { title: '분야 없는 일' }))
  await cell(page, '제안전략 수립', '차주 계획').fill('직접 씀')
  await page.getByRole('button', { name: '할 일에서 불러오기' }).click()
  await expect(cell(page, FIELD, '이슈사항')).toHaveValue('- 활용할 공공데이터 찾기: 원하는 기간의 데이터가 없음')
  await expect(cell(page, '기타', '이번 주 한 일')).toHaveValue('- 과제 후보 의견 모으기')
  await expect(cell(page, '제안전략 수립', '차주 계획')).toHaveValue('직접 씀')
  await expect(page.getByText('분야가 맞지 않는 할 일 1개는 빠졌어요.', { exact: false })).toBeVisible()
  expect((await saved(page, FIELD)).issue_text).toBe('')
  await saveAll(page)
  expect((await saved(page, FIELD)).issue_text).toBe('- 활용할 공공데이터 찾기: 원하는 기간의 데이터가 없음')
})

test('화면에 보이는 표를 복사한다', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await cell(page, FIELD, '이번 주 한 일').fill('- 가\n- 나')
  await page.getByRole('button', { name: '표 복사' }).click()
  await expect(page.getByText('표를 복사했어요.', { exact: false })).toBeVisible()
  const copied = await page.evaluate(async () => {
    const [item] = await navigator.clipboard.read()
    const read = async (type) => (await item.getType(type)).text()
    return { html: await read('text/html'), text: await read('text/plain') }
  })
  expect(copied.html).toContain('<table')
  expect(copied.html).toMatch(/- 가<br\s*\/?>- 나/)
  expect(copied.text.replaceAll('\r', '')).toContain(`${FIELD}\t"- 가\n- 나"\t\t`)
})

test('복사가 막히면 표를 골라 놓은 채 보여준다', async ({ page }) => {
  await page.evaluate(() => { navigator.clipboard.write = () => Promise.reject(new Error('막힘')) })
  await cell(page, FIELD, '이번 주 한 일').fill('직접 복사할 글')
  await page.getByRole('button', { name: '표 복사' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('table')).toContainText('직접 복사할 글')
  expect(await page.evaluate(() => getSelection().toString())).toContain('직접 복사할 글')
  await dialog.getByRole('button', { name: '닫기' }).click()
  await expect(dialog).toHaveCount(0)
})

test('입력 중에 다른 조원이 다른 칸을 고쳐도 둘 다 남는다', async ({ page }) => {
  const mine = cell(page, FIELD, '이번 주 한 일')
  await mine.pressSequentially('작성 중')
  await page.evaluate(async (name) => {
    const { scrum_entries } = await window.__store.loadAll()
    await window.__store.update('scrum_entries', scrum_entries.find((i) => i.week_no === 1 && i.field === name).id, { next_text: '조원이 씀' })
  }, FIELD)
  await page.waitForTimeout(300)
  await expect(mine).toHaveValue('작성 중')
  await saveAll(page)
  await expect(cell(page, FIELD, '차주 계획')).toHaveValue('조원이 씀')
  expect(await saved(page, FIELD)).toMatchObject({ done_text: '작성 중', next_text: '조원이 씀' })
})

test('저장에 실패하면 쓴 글이 남는다', async ({ page }) => {
  await cell(page, FIELD, '이번 주 한 일').fill('남아야 할 글')
  await page.evaluate(() => window.__store.failNext('network'))
  await page.getByRole('button', { name: '저장', exact: true }).click()
  await expect(page.getByText('저장하지 못했어요. 인터넷 연결을 확인해 주세요.')).toBeVisible()
  await expect(cell(page, FIELD, '이번 주 한 일')).toHaveValue('남아야 할 글')
})

test('저장하지 않은 글이 있으면 창을 닫기 전에 묻는다', async ({ page }) => {
  const blocked = () => page.evaluate(() => !window.dispatchEvent(new Event('beforeunload', { cancelable: true })))
  expect(await blocked()).toBe(false)
  await cell(page, FIELD, '이번 주 한 일').fill('쓰던 글')
  expect(await blocked()).toBe(true)
  await go(page, '홈')
  expect(await blocked()).toBe(true)
  await go(page, '스크럼')
  await saveAll(page)
  expect(await blocked()).toBe(false)
})
