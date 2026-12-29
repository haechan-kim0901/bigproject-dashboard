import { expect, test } from '@playwright/test'
import { enter, go } from './helpers.js'

const item = (page, title) => page.getByRole('list', { name: '자료 목록' }).getByRole('listitem').filter({ hasText: title })
const add = async (page, title, url, category = '기사') => {
  await page.getByRole('combobox', { name: '종류', exact: true }).selectOption(category)
  await page.getByLabel('제목', { exact: true }).fill(title)
  await page.getByLabel('주소', { exact: true }).fill(url)
  await page.getByRole('button', { name: '링크 추가' }).click()
}

test.beforeEach(async ({ page }) => {
  await enter(page)
  await go(page, '자료 링크')
})

test('링크를 모아 두고 새 창으로 연다', async ({ page }) => {
  await add(page, '팀 회의', 'https://docs.example.com/minutes')
  const link = item(page, '팀 회의').getByRole('link')
  await expect(link).toHaveAttribute('href', 'https://docs.example.com/minutes')
  await expect(link).toHaveAttribute('target', '_blank')
  await expect(link).toHaveAttribute('rel', 'noopener noreferrer')
  await expect(item(page, '팀 회의')).toContainText('docs.example.com')
  await expect(page.getByRole('list', { name: '자료 목록' }).getByRole('listitem').first()).toContainText('팀 회의')
  await expect(page.getByLabel('주소', { exact: true })).toHaveValue('')
})

test('잘못된 주소는 저장하지 않고 입력을 남긴다', async ({ page }) => {
  await add(page, '나쁜 링크', 'javascript:alert(1)')
  await expect(page.getByText('http 또는 https로 시작하는 주소를 넣어 주세요.')).toBeVisible()
  await expect(item(page, '나쁜 링크')).toHaveCount(0)
  await expect(page.getByLabel('제목', { exact: true })).toHaveValue('나쁜 링크')
})

test('고치고 지운다', async ({ page }) => {
  await add(page, '팀 회의', 'https://example.com/a')
  await item(page, '팀 회의').getByRole('button', { name: '팀 회의 수정' }).click()
  await page.getByLabel('링크 제목').fill('회의 기록')
  await page.getByRole('button', { name: '저장', exact: true }).click()
  await expect(item(page, '회의 기록').getByRole('link')).toHaveAttribute('href', 'https://example.com/a')
  page.once('dialog', (dialog) => dialog.dismiss())
  await page.getByRole('button', { name: '회의 기록 삭제' }).click()
  await expect(item(page, '회의 기록')).toHaveCount(1)
  page.once('dialog', (dialog) => dialog.accept())
  await page.getByRole('button', { name: '회의 기록 삭제' }).click()
  await expect(item(page, '회의 기록')).toHaveCount(0)
})

test('키보드로 고치면 커서가 입력칸으로 갔다가 수정 단추로 돌아온다', async ({ page }) => {
  const edit = page.getByRole('button', { name: '회의록 모음 (예시) 수정' })
  await edit.press('Enter')
  await expect(page.getByLabel('링크 제목')).toBeFocused()
  await page.getByRole('button', { name: '취소' }).press('Enter')
  await expect(edit).toBeFocused()
  await edit.press('Enter')
  await page.getByLabel('링크 제목').press('Enter')
  await expect(edit).toBeFocused()
})

test('저장이 늦어도 그사이 연 다른 링크의 수정 칸은 닫히지 않는다', async ({ page }) => {
  await page.evaluate(() => {
    const { update } = window.__store
    window.__store.update = async (...args) => { await new Promise((resolve) => { window.__finish = resolve }); return update(...args) }
  })
  await page.getByRole('button', { name: '회의록 모음 (예시) 수정' }).click()
  await page.getByLabel('링크 제목').fill('고친 회의록')
  await page.getByRole('button', { name: '저장', exact: true }).click()
  await page.getByRole('button', { name: '발표 자료 폴더 (예시) 수정' }).click()
  await page.evaluate(() => window.__finish())
  await expect(page.getByText('저장했어요.')).toBeVisible()
  await expect(page.getByLabel('링크 제목')).toHaveValue('발표 자료 폴더 (예시)')
})

test('자료를 종류별로 나눠 본다', async ({ page }) => {
  await add(page, '시장 기사', 'https://example.com/news', '기사')
  await expect(item(page, '시장 기사')).toContainText('기사')
  await add(page, '추천 논문', 'https://example.com/paper', '논문')
  const pills = page.getByRole('group', { name: '자료 종류' })
  await expect(pills.getByRole('button', { name: '전체 4' })).toHaveAttribute('aria-pressed', 'true')
  await pills.getByRole('button', { name: '논문 1' }).click()
  await expect(page.getByRole('list', { name: '자료 목록' }).getByRole('listitem')).toHaveCount(1)
  await expect(item(page, '추천 논문')).toBeVisible()
  // 보고 있는 종류로 바로 추가한다.
  await expect(page.getByRole('combobox', { name: '종류', exact: true })).toHaveValue('논문')
  await add(page, '다른 기사', 'https://example.com/b', '기사')
  await expect(page.getByText('추가했어요. 지금 고른 종류에서는 보이지 않아요.')).toBeVisible()
  await expect(page.getByRole('combobox', { name: '종류', exact: true })).toHaveValue('논문')
  await pills.getByRole('button', { name: '데이터 0' }).click()
  await expect(page.getByText('이 종류의 자료가 아직 없어요.')).toBeVisible()
})

test('종류를 고르지 않으면 알리고, 나중에 종류를 바꿀 수 있다', async ({ page }) => {
  await page.getByLabel('주소', { exact: true }).fill('https://example.com/a')
  await page.getByRole('button', { name: '링크 추가' }).click()
  await expect(page.getByText('자료 종류를 골라 주세요.')).toBeVisible()
  await expect(page.getByLabel('주소', { exact: true })).toHaveValue('https://example.com/a')
  await page.getByRole('button', { name: '회의록 모음 (예시) 수정' }).click()
  await page.getByLabel('링크 종류').selectOption('데이터')
  await page.getByRole('button', { name: '저장', exact: true }).click()
  await expect(page.getByRole('button', { name: '데이터 1' })).toBeVisible()
})
