import { expect } from '@playwright/test'

export const NOW = '2026-12-28T09:00:00+09:00'

export const openDemo = async (page) => {
  await page.clock.setFixedTime(NOW)
  await page.goto('/?demo=1')
}

export const enter = async (page, name = '팀원A') => {
  await openDemo(page)
  await page.getByLabel('팀 코드').fill('demo')
  await page.getByRole('button', { name: '들어가기' }).click()
  await page.getByRole('button', { name, exact: true }).click()
  await expect(page.getByRole('navigation')).toBeVisible()
}

export const go = (page, name) => page.getByRole('navigation').getByRole('link', { name, exact: true }).click()
export const task = (page, title) => page.getByRole('article', { name: title, exact: true })
export const column = (page, name) => page.getByRole('region', { name, exact: true })
export const more = (page, title) => task(page, title).getByRole('button', { name: '더보기' }).click()
