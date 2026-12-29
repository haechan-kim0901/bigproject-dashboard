import { expect, test } from '@playwright/test'
import { enter, go } from './helpers.js'

const row = (page, title) => page.getByRole('row').filter({ has: page.getByRole('rowheader', { name: title }) })
const titles = (page) => page.getByRole('rowheader').locator('b')

test.beforeEach(async ({ page }) => {
  await enter(page)
  await go(page, '할 일')
  await page.getByRole('button', { name: '표', exact: true }).click()
})

test('표로 바꾸면 새로고침해도 표로 열린다', async ({ page }) => {
  await expect(titles(page)).toHaveText(['활용할 공공데이터 찾기', '조별 과제 정의서 초안 쓰기', '경쟁사 서비스 살펴보기', '과제 후보 의견 모으기'])
  await expect(row(page, '활용할 공공데이터 찾기')).toContainText('원하는 기간의 데이터가 없음')
  await page.reload()
  await expect(page.getByRole('table', { name: '할 일' })).toBeVisible()
  await page.getByRole('button', { name: '카드', exact: true }).click()
  await expect(page.getByRole('table')).toHaveCount(0)
  await expect(page.getByRole('article').first()).toBeVisible()
})

test('열 제목을 누르면 정렬하고 다시 누르면 뒤집는다', async ({ page }) => {
  const due = page.getByRole('columnheader', { name: '기한' })
  await expect(due).toHaveAttribute('aria-sort', 'ascending')
  await due.getByRole('button').click()
  await expect(due).toHaveAttribute('aria-sort', 'descending')
  await expect(due.getByRole('button')).toBeFocused()
  await expect(titles(page).first()).toHaveText('조별 과제 정의서 초안 쓰기')
  await page.getByRole('columnheader', { name: '할 일' }).getByRole('button').click()
  await expect(due).not.toHaveAttribute('aria-sort')
  await expect(titles(page).first()).toHaveText('경쟁사 서비스 살펴보기')
})

test('표에서 상태를 바꾸고 고치고 막힘을 적는다', async ({ page }) => {
  await row(page, '경쟁사 서비스 살펴보기').getByLabel('상태').selectOption('doing')
  await expect(row(page, '경쟁사 서비스 살펴보기').getByLabel('상태')).toHaveValue('doing')
  await row(page, '경쟁사 서비스 살펴보기').getByRole('button', { name: '더보기' }).click()
  await page.getByLabel('막힘', { exact: true }).check()
  await page.getByLabel('막힌 이유').fill('계정 없음')
  await page.getByRole('button', { name: '이유 저장' }).click()
  await page.getByRole('button', { name: '수정' }).click()
  await page.getByLabel('할 일 제목').fill('경쟁사 조사')
  await page.getByRole('button', { name: '저장', exact: true }).click()
  await expect(row(page, '경쟁사 조사')).toContainText('계정 없음')
})

test('조건을 고르면 표도 걸러지고 끝난 일은 5개만 먼저 보여준다', async ({ page }) => {
  await page.getByLabel('어떤 일').selectOption('blocked')
  await expect(titles(page)).toHaveText(['활용할 공공데이터 찾기'])
  await page.getByLabel('어떤 일').selectOption('')
  await page.evaluate(async () => {
    for (let i = 1; i <= 6; i += 1) await window.__store.insert('tasks', { title: `끝낸 일 ${i}`, status: 'done', completed_at: `2026-12-28T01:0${i}:00Z` })
  })
  await expect(titles(page)).toHaveCount(8)
  await page.getByRole('button', { name: '완료 7개 모두 보기' }).click()
  await expect(titles(page)).toHaveCount(10)
  await page.getByLabel('누구 일').selectOption({ label: '팀원B' })
  await page.getByLabel('어떤 일').selectOption('late')
  await expect(page.getByText('조건에 맞는 일이 없어요.')).toBeVisible()
})

test('휴대폰에서 옆으로 밀고 더보기를 눌러도 펼친 내용이 화면 안에 있다', async ({ page, isMobile }) => {
  test.skip(!isMobile)
  await page.getByRole('region', { name: '할 일 표' }).evaluate((node) => { node.scrollLeft = node.scrollWidth })
  const inside = async (locator) => {
    const box = await locator.evaluate((node) => { const { left, right } = node.getBoundingClientRect(); return { left, right } })
    expect(box.left).toBeGreaterThanOrEqual(0)
    expect(box.right).toBeLessThanOrEqual(375)
  }
  await row(page, '활용할 공공데이터 찾기').getByRole('button', { name: '더보기' }).evaluate((node) => node.click())
  await expect(page.getByRole('button', { name: '이유 저장' })).toBeVisible()
  await inside(page.getByLabel('막힘', { exact: true }))
  await inside(page.getByRole('button', { name: '이유 저장' }))
  await page.getByRole('button', { name: '수정' }).evaluate((node) => node.click())
  await expect(page.getByLabel('할 일 제목')).toBeVisible()
  await inside(page.getByLabel('할 일 제목'))
  await inside(page.getByRole('button', { name: '저장', exact: true }))
})

test('휴대폰에서 옆으로 밀어 둔 자리가 다시 그려도 남는다', async ({ page, isMobile }) => {
  test.skip(!isMobile)
  const box = page.getByRole('region', { name: '할 일 표' })
  await box.evaluate((node) => { node.scrollLeft = 120 })
  await page.evaluate(() => window.__store.insert('tasks', { title: '다른 조원' }))
  await expect(row(page, '다른 조원')).toBeVisible()
  expect(await box.evaluate((node) => node.scrollLeft)).toBe(120)
  const [title, frame] = await Promise.all([row(page, '다른 조원').getByRole('rowheader').boundingBox(), box.boundingBox()])
  expect(title.x).toBeGreaterThanOrEqual(frame.x)
  expect((await page.getByRole('columnheader', { name: '할 일' }).boundingBox()).x).toBe(title.x)
})
