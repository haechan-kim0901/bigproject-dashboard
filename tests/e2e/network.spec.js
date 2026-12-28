import { expect, test } from '@playwright/test'
import { enter, go, more, task } from './helpers.js'

// 실제 저장소처럼 읽기와 쓰기가 늦거나 실패하게 만든다.
const slow = (page, { load = 0, write = 0 }) => page.evaluate(([loadMs, writeMs]) => {
  const store = window.__store
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
  const { loadAll, insert, update } = store
  store.loadAll = async () => { const data = await loadAll(); await wait(loadMs); return data }
  store.insert = async (...args) => { await wait(writeMs); return insert(...args) }
  store.update = async (...args) => { await wait(writeMs); return update(...args) }
}, [load, write])

const breakLoads = (page) => page.evaluate(() => {
  const store = window.__store
  const original = store.loadAll
  store.loadAll = async () => { throw Object.assign(new Error('network'), { name: 'StoreError', kind: 'network' }) }
  window.__repair = () => { store.loadAll = original }
})

test('읽기가 느려도 내가 추가한 일은 바로 보인다', async ({ page }) => {
  await enter(page)
  await go(page, '할 일')
  await slow(page, { load: 1500 })
  await page.getByLabel('새 할 일').fill('느린 추가')
  await page.getByLabel('새 할 일').press('Enter')
  await expect(task(page, '느린 추가')).toBeVisible({ timeout: 1000 })
  await page.waitForTimeout(1800)
  await expect(task(page, '느린 추가')).toBeVisible()
})

test('저장은 됐는데 다시 읽기에 실패해도 저장한 내용이 보이고, 스스로 회복한다', async ({ page }) => {
  await enter(page)
  await go(page, '할 일')
  await breakLoads(page)
  await page.getByLabel('새 할 일').fill('저장된 일')
  await page.getByLabel('새 할 일').press('Enter')
  await expect(task(page, '저장된 일')).toBeVisible()
  await more(page, '저장된 일')
  await task(page, '저장된 일').getByLabel('막힘').check()
  await expect(task(page, '저장된 일').getByLabel('막힘')).toBeChecked()
  await expect(page.getByText('연결 끊김')).toBeVisible()
  await page.evaluate(() => window.__repair())
  await expect(page.getByText('연결 끊김')).toBeHidden({ timeout: 8000 })
  await expect(task(page, '저장된 일').getByLabel('막힘')).toBeChecked()
})

test('처음 읽기에 실패하면 코드를 다시 묻지 않고 재시도한다', async ({ page }) => {
  await enter(page)
  await page.addInitScript(() => {
    let real
    let failures = 1
    Object.defineProperty(window, '__store', {
      get: () => real,
      set: (store) => {
        const { loadAll } = store
        store.loadAll = async () => {
          if (failures-- > 0) throw Object.assign(new Error('network'), { name: 'StoreError', kind: 'network' })
          return loadAll()
        }
        real = store
      },
    })
  })
  await page.reload()
  await expect(page.getByRole('heading', { name: '연결하고 있어요' })).toBeVisible()
  await expect(page.getByLabel('팀 코드')).toHaveCount(0)
  await expect(page.getByText('D-3', { exact: true })).toBeVisible({ timeout: 8000 })
})

test('접속 권한이 끝나면 팀 코드를 다시 묻는다', async ({ page }) => {
  await enter(page)
  await page.evaluate(async () => {
    window.__store.loadAll = async () => { throw Object.assign(new Error('denied'), { name: 'StoreError', kind: 'denied' }) }
    await window.__store.insert('tasks', { title: '알림' })
  })
  await expect(page.getByLabel('팀 코드')).toBeVisible()
  await expect(page.getByText('접속이 끝났어요. 팀 코드를 다시 넣어 주세요.')).toBeVisible()
})

test('저장하는 동안 다음 할 일을 이어서 쓸 수 있다', async ({ page }) => {
  await enter(page)
  await go(page, '할 일')
  await slow(page, { write: 600 })
  const input = page.getByLabel('새 할 일')
  await input.fill('첫째')
  await input.press('Enter')
  await input.pressSequentially('둘째')
  await expect(task(page, '첫째')).toBeAttached()
  await expect(input).toHaveValue('둘째')
})

test('다른 할 일을 고치기 시작해도 쓰던 수정은 열린 채로 남는다', async ({ page }) => {
  await enter(page)
  await go(page, '할 일')
  await slow(page, { write: 400 })
  const first = task(page, '경쟁사 서비스 살펴보기')
  const second = task(page, '과제 후보 의견 모으기')
  await more(page, '경쟁사 서비스 살펴보기')
  await first.getByRole('button', { name: '수정' }).click()
  await first.getByLabel('할 일 제목').fill('쓰던 제목')
  await more(page, '과제 후보 의견 모으기')
  await second.getByRole('button', { name: '수정' }).click()
  await expect(first.getByLabel('할 일 제목')).toHaveValue('쓰던 제목')
  await first.getByRole('button', { name: '저장', exact: true }).click()
  await second.getByLabel('할 일 제목').fill('둘째 수정')
  await expect(task(page, '쓰던 제목')).toBeAttached()
  await expect(second.getByLabel('할 일 제목')).toHaveValue('둘째 수정')
})
