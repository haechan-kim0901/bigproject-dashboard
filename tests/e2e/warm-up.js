import { chromium } from '@playwright/test'

// 쉬던 Edge는 처음 뜰 때 10초 넘게 걸리기도 한다. 그 시간이 첫 테스트의 제한 시간을 쓰지 않게 한다.
export default async (config) => {
  const browser = await chromium.launch({ channel: 'msedge' })
  const page = await browser.newPage()
  await page.goto(`${config.projects[0].use.baseURL}/?demo=1`)
  await browser.close()
}
