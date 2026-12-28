import { expect, test } from '@playwright/test'
import { enter, go, NOW } from './helpers.js'

const at = (page, seconds) => page.clock.setFixedTime(new Date(new Date(NOW).getTime() + seconds * 1000))
const clock = (page) => page.getByRole('main').getByRole('timer')
const button = (page, name) => page.getByRole('main').getByRole('button', { name, exact: true })

// 실제 소리 대신 예약한 시각을 적어 둔다.
const fakeAudio = (page) => page.addInitScript(() => {
  window.__beeps = []
  window.AudioContext = class {
    state = 'running'
    currentTime = 0
    destination = {}
    resume() { return Promise.resolve() }
    createGain() { return { gain: { value: 0 }, connect: (node) => node } }
    createOscillator() {
      const beep = { at: null, stopped: false }
      return {
        frequency: {}, connect: (node) => node,
        start: (time) => { beep.at = time; window.__beeps.push(beep) },
        stop: (time) => { if (time === undefined) beep.stopped = true },
      }
    }
  }
})
const beeps = (page) => page.evaluate(() => [...new Set(window.__beeps.filter((b) => !b.stopped).map((b) => Math.floor(b.at)))])

test.beforeEach(async ({ page }) => {
  await fakeAudio(page)
  await enter(page)
  await go(page, '타이머')
})

test('안건별로 재고 넘기고 결과를 본다', async ({ page }) => {
  await expect(page.getByText('전체 30분')).toBeVisible()
  await button(page, '시작').click()
  await expect(clock(page)).toHaveText('10:00')
  await at(page, 138)
  await expect(clock(page)).toHaveText('07:42')
  await at(page, 545)
  await expect(clock(page)).toHaveAttribute('data-phase', 'soon')
  await at(page, 680)
  await expect(clock(page)).toHaveText('+01:20')
  await expect(clock(page)).toHaveAttribute('data-phase', 'over')
  await expect(page.locator('#toast')).toHaveText('지난주 한 일: 시간이 끝났어요.')
  await expect(page.getByText('예정보다 1분 늦음')).toBeVisible()
  await button(page, '다음 안건').click()
  await expect(clock(page)).toHaveText('10:00')
  await expect(page.getByRole('heading', { name: '막힌 일 나누기' })).toBeVisible()
  await button(page, '다음 안건').click()
  await expect(button(page, '다음 안건')).toHaveCount(0)
  await button(page, '끝내기').click()
  await expect(page.getByRole('row', { name: '지난주 한 일 10:00 11:20' })).toBeVisible()
  await button(page, '새로 준비하기').click()
  await expect(button(page, '시작')).toBeVisible()
})

test('멈추고 1분 더하고 잘못 누른 것을 되돌린다', async ({ page }) => {
  await button(page, '시작').click()
  await at(page, 60)
  await button(page, '일시정지').click()
  await at(page, 600)
  await expect(clock(page)).toHaveText('09:00')
  await button(page, '1분 추가').click()
  await expect(clock(page)).toHaveText('10:00')
  await button(page, '계속').click()
  await button(page, '다음 안건').click()
  await button(page, '이전 안건').click()
  await expect(clock(page)).toHaveText('10:00')
  await button(page, '끝내기').click()
  await expect(page.getByRole('row', { name: '막힌 일 나누기 10:00 안 함' })).toBeVisible()
  await button(page, '이어서 하기').click()
  await expect(clock(page)).toHaveText('10:00')
  await expect(button(page, '계속')).toBeVisible()
})

test('안건을 고치면 새로고침해도 남고 잘못된 시간은 막는다', async ({ page }) => {
  await page.getByLabel('안건 1 이름').fill('주제 정하기')
  await page.getByLabel('안건 1 시간(분)').fill('25')
  await expect(page.getByText('전체 45분')).toBeVisible()
  await button(page, '안건 추가').click()
  await expect(page.getByLabel('안건 4 이름')).toBeFocused()
  await button(page, '안건 2 삭제').click()
  await page.reload()
  await expect(page.getByLabel('안건 1 이름')).toHaveValue('주제 정하기')
  await expect(page.getByLabel(/안건 \d 이름/)).toHaveCount(3)
  await page.getByLabel('안건 2 시간(분)').fill('0')
  await button(page, '시작').click()
  await expect(page.getByText('시간은 1분부터 180분까지 넣어 주세요.')).toBeVisible()
  await expect(page.getByLabel('안건 2 시간(분)')).toBeFocused()
  await expect(button(page, '시작')).toBeVisible()
})

test('발표 연습은 고른 시간이나 적은 시간으로 잰다', async ({ page }) => {
  await button(page, '발표 연습').click()
  await button(page, '15분').click()
  await button(page, '시작').click()
  await expect(clock(page)).toHaveText('15:00')
  await expect(button(page, '다음 안건')).toHaveCount(0)
  await button(page, '끝내기').click()
  await button(page, '새로 준비하기').click()
  await page.getByLabel('발표 시간(분)').fill('7')
  await button(page, '시작').click()
  await expect(clock(page)).toHaveText('07:00')
})

test('다른 메뉴와 새로고침 뒤에도 시간이 이어진다', async ({ page }) => {
  const badge = page.getByRole('banner').getByRole('link', { name: /타이머 보기/ })
  await expect(badge).toHaveCount(0)
  await button(page, '시작').click()
  await expect(badge).toHaveCount(0)
  await go(page, '할 일')
  await at(page, 60)
  await expect(badge).toContainText('09:00')
  await page.reload()
  await expect(badge).toContainText('09:00')
  await badge.click()
  await expect(clock(page)).toHaveText('09:00')
})

test('소리는 끝나는 때에 맞춰 예약하고 멈추거나 끄면 취소한다', async ({ page }) => {
  await button(page, '시작').click()
  await expect.poll(() => beeps(page)).toEqual([600])
  await at(page, 60)
  await button(page, '일시정지').click()
  await expect.poll(() => beeps(page)).toEqual([])
  await button(page, '계속').click()
  await expect.poll(() => beeps(page)).toEqual([540])
  await button(page, '1분 추가').click()
  await expect.poll(() => beeps(page)).toEqual([600])
  await page.getByRole('checkbox', { name: '끝날 때 소리' }).click()
  await expect.poll(() => beeps(page)).toEqual([])
})

test('새로고침한 뒤에는 화면을 눌러야 소리가 난다고 알린다', async ({ page }) => {
  const hint = page.getByText('소리를 켜려면 화면을 한 번 눌러 주세요.')
  await button(page, '시작').click()
  await expect(hint).toBeHidden()
  await page.reload()
  await expect(hint).toBeVisible()
  await page.getByRole('heading', { name: '타이머' }).click()
  await expect(hint).toBeHidden()
  await expect.poll(() => beeps(page)).toEqual([600])
})

test('이 기기에서 나가면 타이머도 지운다', async ({ page }) => {
  await page.getByLabel('안건 1 이름').fill('우리끼리 이야기')
  await button(page, '시작').click()
  await go(page, '설정')
  await button(page, '이 기기에서 나가기').click()
  await expect(page.getByLabel('팀 코드')).toBeVisible()
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain('우리끼리')
})

test('오디오 시계가 실제 시간과 어긋나면 소리를 다시 맞춘다', async ({ page }) => {
  await button(page, '시작').click()
  await expect.poll(() => beeps(page)).toEqual([600])
  await at(page, 60) // 오디오 시계는 0에 멈춰 있다
  await expect.poll(() => beeps(page)).toEqual([540])
})

test('컴퓨터가 잠든 사이 끝났으면 깨어나자마자 울린다', async ({ page }) => {
  await button(page, '시작').click()
  await expect.poll(() => beeps(page)).toEqual([600])
  await at(page, 900)
  await expect.poll(() => beeps(page)).toEqual([0])
})

test('다른 메뉴에서 새로고침해도 소리가 꺼진 것을 알 수 있다', async ({ page }) => {
  await button(page, '시작').click()
  await go(page, '할 일')
  const off = page.getByRole('banner').getByText('소리 꺼짐')
  await expect(off).toBeHidden()
  await page.reload()
  await expect(off).toBeVisible()
  await page.getByRole('heading', { name: '할 일', exact: true }).click()
  await expect(off).toBeHidden()
})
