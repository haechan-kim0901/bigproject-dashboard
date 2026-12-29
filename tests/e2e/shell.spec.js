import { expect, test } from '@playwright/test'
import { enter, go, openDemo } from './helpers.js'

const nav = (page) => page.getByRole('navigation')
const link = (page, name) => nav(page).getByRole('link', { name, exact: true })

test('PC에서는 왼쪽에 모든 메뉴가 보이고 지금 화면을 표시한다', async ({ page, isMobile }) => {
  test.skip(isMobile)
  await enter(page)
  for (const name of ['홈', '할 일', '스크럼', '일정', '타이머', '자료 링크', '설정']) await expect(link(page, name)).toBeVisible()
  await expect(nav(page).getByRole('button', { name: '더보기' })).toBeHidden()
  const [menu, main] = await Promise.all([nav(page).boundingBox(), page.getByRole('main').boundingBox()])
  expect(menu.x + menu.width).toBeLessThanOrEqual(main.x)
  await go(page, '일정')
  await expect(link(page, '일정')).toHaveAttribute('aria-current', 'page')
})

test('사이드바를 접으면 새로고침해도 접혀 있고 메뉴 이름은 읽을 수 있다', async ({ page, isMobile }) => {
  test.skip(isMobile)
  await enter(page)
  const wide = (await page.getByRole('banner').boundingBox()).width
  await page.getByRole('button', { name: '메뉴 접기' }).click()
  await expect(page.getByRole('button', { name: '메뉴 펼치기' })).toBeFocused()
  expect((await page.getByRole('banner').boundingBox()).width).toBeLessThan(wide / 2)
  await page.reload()
  await expect(page.getByRole('button', { name: '메뉴 펼치기' })).toBeVisible()
  await go(page, '할 일')
  await expect(page.getByRole('heading', { name: '할 일', exact: true })).toBeVisible()
})

test('할 일 옆에 내게 남은 일의 수를 보여주고 읽어 준다', async ({ page, isMobile }) => {
  test.skip(isMobile)
  await enter(page)
  await expect(link(page, '할 일').getByText('1', { exact: true })).toBeVisible()
  await expect(link(page, '할 일')).toHaveAccessibleDescription('내게 남은 일 1개')
  await page.evaluate(async () => {
    const { members } = await window.__store.loadAll()
    await window.__store.insert('tasks', { title: '새 일', assignee_id: members.find((m) => m.name === '팀원A').id })
  })
  await expect(link(page, '할 일').getByText('2', { exact: true })).toBeVisible()
})

test('조원이 고쳐 화면이 다시 그려져도 메뉴에 둔 커서가 남는다', async ({ page }) => {
  await enter(page)
  await link(page, '스크럼').focus()
  await page.evaluate(() => window.__store.insert('tasks', { title: '다른 조원', due_date: '2026-12-27' }))
  await expect(page.getByRole('region', { name: '지금 챙길 일' }).getByText('다른 조원', { exact: true })).toBeVisible()
  await expect(link(page, '스크럼')).toBeFocused()
})

test('휴대폰에서는 아래쪽 메뉴와 더보기를 쓴다', async ({ page, isMobile }) => {
  test.skip(!isMobile)
  await enter(page)
  const more = nav(page).getByRole('button', { name: '더보기' })
  const box = await link(page, '홈').boundingBox()
  expect(box.y).toBeGreaterThan(700)
  await expect(link(page, '설정')).toBeHidden()
  await more.click()
  await expect(more).toHaveAttribute('aria-expanded', 'true')
  await expect(link(page, '설정')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(link(page, '설정')).toBeHidden()
  await expect(more).toBeFocused()
  await more.click()
  await page.getByRole('heading', { level: 1 }).click()
  await expect(link(page, '설정')).toBeHidden()
  await more.click()
  await link(page, '설정').click()
  await expect(page.getByRole('heading', { name: '설정', level: 1 })).toBeVisible()
  await expect(link(page, '설정')).toBeHidden()
  await expect(more).toHaveClass(/current/)
})

test('휴대폰에서 스크럼 저장 단추가 아래쪽 메뉴에 가리지 않는다', async ({ page, isMobile }) => {
  test.skip(!isMobile)
  await enter(page)
  await go(page, '스크럼')
  await page.getByRole('button', { name: '저장', exact: true }).click()
  await expect(page.getByText('바뀐 내용이 없어요.')).toBeVisible()
  const [toast, save, bar] = await Promise.all([page.locator('#toast'), page.getByRole('button', { name: '저장', exact: true }), link(page, '홈')].map((node) => node.boundingBox()))
  expect(save.y + save.height).toBeLessThanOrEqual(bar.y)
  expect(toast.y + toast.height).toBeLessThanOrEqual(save.y)
})

test('다시 그려도 타이머 표시에 둔 커서가 남는다', async ({ page }) => {
  await enter(page)
  await go(page, '타이머')
  await page.getByRole('button', { name: '시작' }).click()
  await go(page, '홈')
  const badge = page.getByRole('banner').getByRole('link', { name: /타이머 보기/ })
  await badge.focus()
  await page.evaluate(() => window.__store.insert('tasks', { title: '다른 조원', due_date: '2026-12-27' }))
  await expect(page.getByRole('region', { name: '지금 챙길 일' }).getByText('다른 조원', { exact: true })).toBeVisible()
  await expect(badge).toBeFocused()
})

test('서비스 이름이 탭, 로그인 화면, 메뉴 위에 나온다', async ({ page }) => {
  await openDemo(page)
  await expect(page).toHaveTitle('빅프로젝트 타임라인')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('빅프로젝트 타임라인')
  await enter(page)
  const banner = page.getByRole('banner')
  await expect(banner.getByText('빅프로젝트 타임라인', { exact: true })).toBeVisible()
  await expect(banner.getByText('예시 조 · 팀원A', { exact: true })).toBeVisible()
})

test('조 이름이 길어도 화면이 옆으로 밀리지 않는다', async ({ page }) => {
  await enter(page)
  await page.evaluate(() => window.__store.update('settings', 1, { team_name: '가나다라마바사아자차카타파하가나다라마바사아자차카타파하가나' }))
  await expect(page.getByRole('banner').getByText(/가나다라/)).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})
