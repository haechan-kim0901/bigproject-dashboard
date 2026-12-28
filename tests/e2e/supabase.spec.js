import { expect, test } from '@playwright/test'
import { DELIVERABLES, SCRUM_ENTRIES, STAGES, WEEKS } from '../../js/lib/seed.js'

// 실제 supabase-js를 쓰되 외부로는 아무것도 보내지 않는다.
const ID = '11111111-1111-4111-8111-111111111111'
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' }
const part = (value) => Buffer.from(JSON.stringify(value)).toString('base64url')
const token = () => `${part({ alg: 'HS256', typ: 'JWT' })}.${part({ sub: ID, role: 'authenticated', exp: Math.floor(Date.now() / 1000) + 3600 })}.x`

const fakeServer = async (page) => {
  const requests = []
  const server = { requests, ended: false }
  const tables = {
    settings: [{ id: 1, team_name: '시험 조' }], members: [{ id: ID, name: '팀원A', role: '', sort: 1 }], stages: STAGES,
    weeks: WEEKS.map((week) => ({ ...week, due_time: week.due_time && `${week.due_time}:00` })).reverse(),
    deliverables: DELIVERABLES, scrum_entries: SCRUM_ENTRIES, tasks: [], links: [],
  }
  await page.routeWebSocket(/supabase\.co/, () => {})
  await page.route(/supabase\.co/, async (route) => {
    const request = route.request()
    const url = new URL(request.url())
    const reply = (status, json) => route.fulfill({ status, json, headers: CORS })
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS })
    requests.push({ method: request.method(), path: url.pathname, search: url.search, body: request.postData() })
    if (url.pathname.endsWith('/token')) {
      if (request.postDataJSON().password !== 'right') return reply(400, { code: 'invalid_credentials', error_code: 'invalid_credentials', msg: 'Invalid login credentials' })
      return reply(200, { access_token: token(), refresh_token: 'r', token_type: 'bearer', expires_in: 3600, user: { id: ID, aud: 'authenticated', role: 'authenticated' } })
    }
    if (url.pathname.endsWith('/logout')) return route.fulfill({ status: 204, headers: CORS })
    if (server.ended) return reply(401, { code: '42501', message: 'permission denied' })
    const table = url.pathname.split('/').at(-1)
    if (request.method() === 'GET') return reply(200, tables[table])
    if (request.method() === 'POST') {
      const row = { id: crypto.randomUUID(), status: 'todo', blocked: false, blocked_reason: '', ...request.postDataJSON() }
      tables[table] = [...tables[table], row]
      return reply(201, [row])
    }
    return reply(200, [])
  })
  return Object.assign(server, { tables })
}

const signIn = async (page, code) => {
  await page.getByLabel('팀 코드').fill(code)
  await page.getByLabel('팀 코드').press('Enter')
}

test('틀린 코드는 알려주고, 맞는 코드로 들어가 할 일을 저장한다', async ({ page }) => {
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  const { requests } = await fakeServer(page)
  await page.goto('/')
  await signIn(page, 'wrong')
  await expect(page.getByText('팀 코드가 맞지 않아요.')).toBeVisible()
  await signIn(page, 'right')
  await page.getByRole('button', { name: '팀원A' }).click()
  await expect(page.getByText('12/31 17:00', { exact: true })).toBeVisible()
  await page.getByRole('link', { name: '할 일' }).click()
  await page.getByLabel('새 할 일').fill('실제 저장')
  await page.getByLabel('새 할 일').press('Enter')
  await expect(page.getByText('실제 저장')).toBeVisible()
  expect(requests.find((r) => r.method === 'POST' && r.path.endsWith('/tasks')).body).toContain('실제 저장')
  await page.reload()
  await expect(page.getByText('실제 저장')).toBeVisible()
  expect(errors).toEqual([])
})

test('나가기는 이 기기만 내보낸다', async ({ page }) => {
  const { requests } = await fakeServer(page)
  await page.goto('/')
  await signIn(page, 'right')
  await page.getByRole('button', { name: '팀원A' }).click()
  await page.getByRole('link', { name: '설정' }).click()
  await page.getByRole('button', { name: '나가기' }).click()
  await expect(page.getByLabel('팀 코드')).toBeVisible()
  expect(requests.find((r) => r.path.endsWith('/logout')).search).toBe('?scope=local')
})

test('접속이 끝난 뒤 저장하면 팀 코드를 다시 묻는다', async ({ page }) => {
  const server = await fakeServer(page)
  await page.goto('/')
  await signIn(page, 'right')
  await page.getByRole('button', { name: '팀원A' }).click()
  await page.getByRole('link', { name: '할 일' }).click()
  server.ended = true
  await page.getByLabel('새 할 일').fill('늦은 저장')
  await page.getByLabel('새 할 일').press('Enter')
  await expect(page.getByLabel('팀 코드')).toBeVisible()
})

test('실시간 연결이 막히면 계속 알리고, 조원의 수정은 주기적으로 읽는다', async ({ page }) => {
  await page.clock.install()
  const server = await fakeServer(page) // WebSocket은 열리지만 응답하지 않는다
  await page.goto('/')
  await signIn(page, 'right')
  await page.getByRole('button', { name: '팀원A' }).click()
  await page.getByRole('link', { name: '할 일' }).click()
  await page.clock.fastForward(11_000)
  await expect(page.getByText('연결 끊김')).toBeVisible()
  await page.getByLabel('새 할 일').fill('내 저장')
  await page.getByLabel('새 할 일').press('Enter')
  await expect(page.getByText('내 저장')).toBeVisible()
  await page.waitForTimeout(500)
  await expect(page.getByText('연결 끊김')).toBeVisible()
  server.tables.tasks = [...server.tables.tasks, { ...server.tables.tasks[0], id: ID, title: '조원의 일' }]
  await page.getByLabel('새 할 일').blur()
  await page.clock.fastForward(31_000)
  await expect(page.getByText('조원의 일')).toBeVisible()
})
