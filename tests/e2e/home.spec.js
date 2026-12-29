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
  const item = page.getByRole('region', { name: '지금 챙길 일' }).getByRole('listitem').filter({ hasText: title })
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
  for (const name of ['홈', '할 일', '스크럼', '타이머', '자료 링크', '일정', '설정']) {
    await go(page, name)
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    expect(overflow, name).toBeLessThanOrEqual(0)
  }
  await go(page, '할 일')
  await page.getByRole('button', { name: '표', exact: true }).click()
  await expect(page.getByRole('table')).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), '표').toBeLessThanOrEqual(0)
})

test('조 전체의 급한 일을 모아 보여주고 내 일은 홈에서 끝낸다', async ({ page }) => {
  await enter(page)
  await page.evaluate(async () => {
    const { members } = await window.__store.loadAll()
    const mine = members.find((m) => m.name === '팀원A').id
    await window.__store.insert('tasks', { title: '늦은 일', assignee_id: mine, due_date: '2026-12-27' })
    await window.__store.insert('tasks', { title: '오늘 일', assignee_id: mine, due_date: '2026-12-28' })
    await window.__store.insert('tasks', { title: '주인 없는 늦은 일', due_date: '2026-12-26' })
    await window.__store.insert('tasks', { title: '급하지 않은 일', assignee_id: mine, due_date: '2026-12-29' })
  })
  const items = page.getByRole('region', { name: '지금 챙길 일' }).getByRole('listitem')
  await expect(items).toHaveText([/막힘.*활용할 공공데이터 찾기.*원하는 기간/, /기한 지남.*주인 없는 늦은 일/, /기한 지남.*늦은 일.*12\/27 지남/, /오늘까지.*오늘 일/])
  await expect(items.nth(1).getByRole('checkbox')).toHaveCount(0)
  await page.getByRole('checkbox', { name: /늦은 일/ }).click()
  await expect(items).toHaveCount(3)
  await go(page, '할 일')
  await expect(column(page, '완료').getByRole('article', { name: '늦은 일' })).toBeVisible()
})

test('조원별로 지금 하는 일을 보여준다', async ({ page }) => {
  await enter(page)
  const people = page.getByRole('region', { name: '조원별 현황' })
  const a = people.getByRole('listitem', { name: '팀원A' })
  const b = people.getByRole('listitem', { name: '팀원B' })
  await expect(b).toContainText('조별 과제 정의서 초안 쓰기')
  await expect(b).toContainText('남은 일 1')
  await expect(a).toContainText('막힘 1')
  await expect(a).toContainText('완료 1')
  await expect(people.getByRole('listitem', { name: '담당자 없음' })).toContainText('남은 일 1')
})

test('맡은 일이 없는 조원에게 홈에서 일을 맡긴다', async ({ page }) => {
  await enter(page)
  await page.evaluate(() => window.__store.insert('members', { name: '팀원C', sort: 3 }))
  await page.getByRole('region', { name: '조원별 현황' }).getByRole('link', { name: '팀원C에게 일 맡기기' }).click()
  await expect(page.getByLabel('담당자').first()).toHaveValue(await page.evaluate(async () => (await window.__store.loadAll()).members.find((m) => m.name === '팀원C').id))
  await page.getByLabel('새 할 일').fill('발표 자료 모으기')
  await page.getByRole('button', { name: '추가', exact: true }).click()
  await expect(page.getByRole('article', { name: '발표 자료 모으기' })).toContainText('팀원C')
  await go(page, '홈')
  await expect(page.getByRole('region', { name: '조원별 현황' }).getByRole('listitem', { name: '팀원C' })).toContainText('남은 일 1')
})

const nameOf = (select) => select.evaluate((node) => node.selectedOptions[0].textContent)

test('일 맡기기는 고르다 만 담당자보다 앞서고 떠나면 다시 내 일로 시작한다', async ({ page }) => {
  await enter(page)
  await page.evaluate(() => window.__store.insert('members', { name: '팀원C', sort: 3 }))
  await go(page, '할 일')
  const options = page.getByRole('button', { name: '담당자, 기한, 분야 정하기' })
  if (await options.isVisible()) await options.click()
  const assignee = page.getByLabel('담당자').first()
  await assignee.selectOption({ label: '팀원B' })
  await go(page, '홈')
  const assign = page.getByRole('link', { name: '팀원C에게 일 맡기기' })
  await assign.click()
  await expect.poll(() => nameOf(assignee)).toBe('팀원C')
  await go(page, '홈')
  await go(page, '할 일')
  await expect.poll(() => nameOf(assignee)).toBe('팀원A')
})

test('화면을 다시 그려도 홈의 링크에 둔 커서가 남는다', async ({ page }) => {
  await enter(page)
  await page.evaluate(() => window.__store.insert('members', { name: '팀원C', sort: 3 }))
  for (const name of [/^예정/, /^내 할 일/, '팀원C에게 일 맡기기', '일정 자세히 보기']) {
    const link = page.getByRole('main').getByRole('link', { name })
    await link.focus()
    await page.evaluate((title) => window.__store.insert('tasks', { title, due_date: '2026-12-27' }), `다시 그리기 ${name}`)
    await expect(page.getByRole('region', { name: '지금 챙길 일' }).getByText(`다시 그리기 ${name}`)).toBeVisible()
    await expect(link).toBeFocused()
  }
})

test('이름을 바꾸면 완료한 일 그래프는 전체부터 보여준다', async ({ page }) => {
  await enter(page)
  await page.getByRole('button', { name: '내 일' }).click()
  await go(page, '설정')
  await page.getByRole('button', { name: '다른 이름 고르기' }).click()
  await page.getByRole('button', { name: '팀원B', exact: true }).click()
  await go(page, '홈')
  await expect(page.getByRole('button', { name: '전체', exact: true })).toHaveAttribute('aria-pressed', 'true')
})

test('할 일 숫자를 누르면 그 일만 보여준다', async ({ page }) => {
  await enter(page)
  await page.evaluate(() => window.__store.insert('tasks', { title: '늦은 일', due_date: '2026-12-27' }))
  const card = page.getByRole('region', { name: '할 일', exact: true })
  const number = (name) => card.getByRole('link', { name })
  await expect(card.getByRole('img', { name: '할 일 5건 중 1건 완료, 20%' })).toBeVisible()
  await expect(number(/^예정 2/)).toBeVisible()
  await expect(number(/^진행 중 2/)).toBeVisible()
  await number(/^기한 지남 1/).click()
  await expect(page.getByRole('article')).toHaveCount(1)
  await expect(page.getByRole('article', { name: '늦은 일' })).toBeVisible()
  await go(page, '홈')
  await number(/^막힘 1/).click()
  await expect(page.getByLabel('어떤 일')).toHaveValue('blocked')
  await expect(page.getByRole('article', { name: '활용할 공공데이터 찾기' })).toBeVisible()
  await expect(page.getByRole('article')).toHaveCount(1)
  await go(page, '홈')
  await number(/^내 할 일 1/).click()
  await expect(page.getByRole('article')).toHaveCount(2)
  await expect(page.getByLabel('누구 일')).toContainText('팀원A')
})

test('산출물 도넛은 체크하면 바로 바뀐다', async ({ page }) => {
  await enter(page)
  const card = page.getByRole('region', { name: '이번 주 산출물' })
  await expect(card.getByRole('img', { name: '산출물 3건 중 0건 완료, 0%' })).toBeVisible()
  await card.getByRole('checkbox', { name: 'Weekly Scrum' }).check()
  await expect(card.getByRole('img', { name: '산출물 3건 중 1건 완료, 33%' })).toBeVisible()
})

test('최근 7일에 완료한 일을 전체와 내 일로 바꿔 본다', async ({ page }) => {
  await enter(page)
  await page.evaluate(async () => {
    const b = (await window.__store.loadAll()).members.find((m) => m.name === '팀원B').id
    await window.__store.insert('tasks', { title: '어제 끝낸 일', assignee_id: b, status: 'done', completed_at: '2026-12-27T03:00:00Z' })
  })
  const card = page.getByRole('region', { name: '완료한 일' })
  await expect(card.getByRole('img')).toHaveAccessibleName(/12\/26 0건, 12\/27 1건, 12\/28 1건$/)
  await card.getByRole('button', { name: '내 일' }).click()
  await expect(card.getByRole('img')).toHaveAccessibleName(/12\/27 0건, 12\/28 1건$/)
  await expect(card.getByRole('button', { name: '내 일' })).toHaveAttribute('aria-pressed', 'true')
  await expect(card.getByRole('button', { name: '내 일' })).toBeFocused()
})

test('완료한 일이 없으면 그래프 대신 안내를 보여준다', async ({ page }) => {
  await enter(page, '팀원B')
  const card = page.getByRole('region', { name: '완료한 일' })
  await card.getByRole('button', { name: '내 일' }).click()
  await expect(card.getByRole('img')).toHaveCount(0)
  await expect(card).toContainText('최근 7일 동안 완료한 일이 없어요.')
})

test('8주 일정에서 이번 주와 제출 여부를 보여준다', async ({ page }) => {
  await enter(page)
  await page.evaluate(() => window.__store.update('weeks', 2, { submitted: true }))
  const weeks = page.getByRole('region', { name: '8주 일정' })
  const rows = weeks.getByRole('listitem')
  await expect(rows).toHaveCount(8)
  await expect(rows.first()).toContainText('12/31')
  await expect(rows.first()).toHaveAttribute('aria-current', 'step')
  await expect(rows.nth(1)).toContainText('제출 완료')
  await weeks.getByRole('link', { name: '일정 자세히 보기' }).click()
  await expect(page.getByRole('heading', { name: '주차별 일정' })).toBeVisible()
})

test('휴대폰에서는 지금 챙길 일이 할 일 도넛보다 먼저 나온다', async ({ page, isMobile }) => {
  await enter(page)
  const topOf = async (name) => (await page.getByRole('region', { name, exact: true }).boundingBox()).y
  expect(await topOf('지금 챙길 일') < await topOf('할 일')).toBe(Boolean(isMobile))
  // 키보드와 화면 낭독기도 보이는 순서대로 지나간다.
  const titles = await page.getByRole('main').getByRole('heading', { level: 2 }).allTextContents()
  expect(titles.indexOf('지금 챙길 일') < titles.indexOf('할 일')).toBe(Boolean(isMobile))
})

test('나눔스퀘어라운드를 대시보드 안에서 불러온다', async ({ page }) => {
  const fonts = []
  page.on('response', (response) => { if (response.url().endsWith('.woff2')) fonts.push([new URL(response.url()).host === new URL(page.url()).host, response.status()]) })
  await enter(page)
  await page.evaluate(() => document.fonts.ready)
  expect(await page.evaluate(() => [...document.fonts].filter(({ status }) => status === 'loaded').map(({ family, weight }) => `${family.replaceAll('"', '')} ${weight}`).sort()))
    .toEqual(['NanumSquareRound 400', 'NanumSquareRound 700'])
  expect(fonts.length).toBeGreaterThan(0)
  expect(fonts.every(([sameHost, status]) => sameHost && status === 200)).toBe(true)
})

test('급한 일이 많으면 나머지를 할 일에서 본다', async ({ page }) => {
  await enter(page)
  await page.evaluate(async () => { for (let i = 1; i <= 9; i += 1) await window.__store.insert('tasks', { title: `늦은 일 ${i}`, due_date: '2026-12-27' }) })
  await expect(page.getByRole('region', { name: '지금 챙길 일' }).getByRole('listitem')).toHaveCount(8)
  await page.getByRole('link', { name: '2개 더 보기' }).click()
  await expect(page.getByRole('article')).toHaveCount(10)
})
