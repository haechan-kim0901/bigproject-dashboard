import { expect, test } from '@playwright/test'
import { enter, go, openDemo } from './helpers.js'

test('틀린 코드로는 들어갈 수 없다', async ({ page }) => {
  await openDemo(page)
  await page.getByLabel('팀 코드').fill('wrong')
  await page.getByRole('button', { name: '들어가기' }).click()
  await expect(page.getByText('팀 코드가 맞지 않아요.')).toBeVisible()
  await expect(page.getByText('팀원A')).toHaveCount(0)
  await expect(page.getByRole('navigation')).toBeHidden()
})

test('이번 주차와 마감을 보여주고 새로고침해도 다시 묻지 않는다', async ({ page }) => {
  await enter(page)
  await expect(page.getByRole('heading', { name: '1주차 · 과제 심의' })).toBeVisible()
  await expect(page.getByText('D-3', { exact: true })).toBeVisible()
  await expect(page.getByText('12/31 17:00')).toBeVisible()
  await page.reload()
  await expect(page.getByText('D-3', { exact: true })).toBeVisible()
})

test('산출물 체크가 유지된다', async ({ page }) => {
  await enter(page)
  await page.getByRole('checkbox', { name: 'Weekly Scrum' }).check()
  await go(page, '할 일')
  await go(page, '홈')
  await expect(page.getByRole('checkbox', { name: 'Weekly Scrum' })).toBeChecked()
  await expect(page.getByRole('checkbox', { name: '조별 과제 정의서' })).not.toBeChecked()
})

test('막힌 일을 보여주고 입력한 글자를 그대로 표시한다', async ({ page }) => {
  await enter(page)
  const title = '<img src=x onerror=alert(1)>'
  await page.evaluate(async (value) => {
    const { members } = await window.__store.loadAll()
    const b = members.find((m) => m.name === '팀원B')
    await window.__store.insert('tasks', { title: value, assignee_id: b.id, blocked: true, blocked_reason: '답변 대기' })
  }, title)
  const item = page.getByRole('region', { name: '막힌 일' }).getByRole('listitem').filter({ hasText: title })
  await expect(item).toContainText('답변 대기')
  await expect(item).toContainText('팀원B')
  await expect(page.locator('main img')).toHaveCount(0)
})

test('삭제된 조원은 이름을 다시 고른다', async ({ page }) => {
  await enter(page)
  await page.evaluate(async () => {
    const { members } = await window.__store.loadAll()
    await window.__store.remove('members', members.find((m) => m.name === '팀원A').id)
  })
  await expect(page.getByRole('heading', { name: '누구신가요?' })).toBeVisible()
})

test('가로로 넘치는 화면이 없다', async ({ page }) => {
  await enter(page)
  for (const name of ['홈', '할 일', '일정', '설정']) {
    await go(page, name)
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    expect(overflow, name).toBeLessThanOrEqual(0)
  }
})
