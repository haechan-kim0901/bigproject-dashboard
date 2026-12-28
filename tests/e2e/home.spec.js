import { expect, test } from '@playwright/test'
import { column, enter, go, openDemo } from './helpers.js'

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
  for (const name of ['홈', '할 일', '스크럼', '타이머', '일정', '설정']) {
    await go(page, name)
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    expect(overflow, name).toBeLessThanOrEqual(0)
  }
})

test('내 할 일을 급한 순서로 보여주고 홈에서 끝낸다', async ({ page }) => {
  await enter(page)
  await page.evaluate(async () => {
    const { members } = await window.__store.loadAll()
    const mine = members.find((m) => m.name === '팀원A').id
    await window.__store.insert('tasks', { title: '늦은 일', assignee_id: mine, due_date: '2026-12-27' })
    await window.__store.insert('tasks', { title: '오늘 일', assignee_id: mine, due_date: '2026-12-28' })
  })
  const items = page.getByRole('region', { name: '내 할 일' }).getByRole('listitem')
  await expect(items).toHaveText([/늦은 일.*12\/27 지남/, /오늘 일.*오늘까지/, /활용할 공공데이터 찾기.*내일까지/])
  await page.getByRole('checkbox', { name: /늦은 일/ }).click()
  await expect(items).toHaveCount(2)
  await go(page, '할 일')
  await expect(column(page, '완료').getByRole('article', { name: '늦은 일' })).toBeVisible()
})

test('조원별로 지금 하는 일을 보여준다', async ({ page }) => {
  await enter(page)
  const people = page.getByRole('region', { name: '조원별 현황' })
  const b = people.getByRole('listitem', { name: '팀원B' })
  await expect(b).toContainText('조별 과제 정의서 초안 쓰기')
  await expect(b).toContainText('진행 중 1')
  await expect(people.getByRole('listitem', { name: '팀원A' })).toContainText('막힘 1')
  await expect(people.getByRole('listitem', { name: '담당자 없음' })).toContainText('예정 1')
})
