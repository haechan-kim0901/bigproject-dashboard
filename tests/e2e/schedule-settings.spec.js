import { expect, test } from '@playwright/test'
import { enter, go, task } from './helpers.js'

test.beforeEach(async ({ page }) => { await enter(page) })

const week = (page, no) => page.getByRole('group', { name: `${no}주차`, exact: true })
const openWeek = async (page, no) => { await week(page, no).locator('summary').click() }

test('8개 주차를 순서대로 보여주고 이번 주를 표시한다', async ({ page }) => {
  await go(page, '일정')
  await expect(page.locator('details.week')).toHaveCount(8)
  await expect(page.locator('details.week .week-no')).toHaveText([1, 2, 3, 4, 5, 6, 7, 8].map((n) => `${n}주차`))
  await expect(page.locator('details.week[aria-current="true"]')).toHaveAccessibleName('1주차')
})

test('마감 시각과 코칭 메모를 저장한다', async ({ page }) => {
  await go(page, '일정')
  await openWeek(page, 2)
  await week(page, 2).getByLabel('마감 시각').fill('17:00')
  await week(page, 2).getByLabel('코칭 메모').fill('주제 범위 좁히기')
  await week(page, 2).getByRole('button', { name: '저장' }).click()
  await expect(page.getByText('저장했어요.')).toBeVisible()
  await go(page, '홈')
  await go(page, '일정')
  await expect(week(page, 2).getByLabel('마감 시각')).toHaveValue('17:00')
  await expect(week(page, 2).getByLabel('코칭 메모')).toHaveValue('주제 범위 좁히기')
  await expect(week(page, 2).locator('summary')).toContainText('1/8 17:00')
})

test('마감일은 비울 수 없다', async ({ page }) => {
  await go(page, '일정')
  await openWeek(page, 2)
  await week(page, 2).getByLabel('마감일').fill('')
  await week(page, 2).getByRole('button', { name: '저장' }).click()
  await expect(page.getByText('마감일을 입력해 주세요.')).toBeVisible()
  await expect(week(page, 2).locator('summary')).toContainText('1/8')
})

test('제출하면 홈에 제출 완료로 나온다', async ({ page }) => {
  await go(page, '일정')
  await week(page, 1).getByLabel('제출함').check()
  await go(page, '홈')
  await expect(page.locator('.dday')).toHaveText('제출 완료')
  await expect(page.getByRole('region', { name: '8주 일정' }).getByRole('listitem').first()).toContainText('제출 완료')
})

test('심의 상태는 단계마다 따로 바뀐다', async ({ page }) => {
  await go(page, '일정')
  await page.getByLabel('과제 심의 상태').selectOption('revise')
  await go(page, '홈')
  await go(page, '일정')
  await expect(page.getByLabel('과제 심의 상태')).toHaveValue('revise')
  await expect(page.getByLabel('타당성 검토 상태')).toHaveValue('before')
})

test('조 이름과 조원을 고친다', async ({ page }) => {
  await go(page, '설정')
  await page.getByLabel('조 이름', { exact: true }).fill('3조')
  await page.getByRole('button', { name: '조 이름 저장' }).click()
  await expect(page.getByRole('banner')).toContainText('3조')
  await page.getByLabel('새 조원 이름').fill('팀원C')
  await page.getByRole('button', { name: '조원 추가' }).click()
  const row = page.getByRole('group', { name: '팀원C' })
  await row.getByLabel('역할').fill('발표')
  await row.getByRole('button', { name: '저장' }).click()
  await go(page, '홈')
  await go(page, '설정')
  await expect(page.getByRole('group', { name: '팀원C' }).getByLabel('역할')).toHaveValue('발표')
})

test('조원을 지워도 할 일은 남는다', async ({ page }) => {
  await page.evaluate(async () => {
    const { members } = await window.__store.loadAll()
    await window.__store.insert('tasks', { title: 'B의 일', assignee_id: members.find((m) => m.name === '팀원B').id })
  })
  await go(page, '설정')
  page.once('dialog', (dialog) => dialog.accept())
  await page.getByRole('group', { name: '팀원B' }).getByRole('button', { name: '삭제' }).click()
  await expect(page.getByRole('group', { name: '팀원B' })).toHaveCount(0)
  await go(page, '할 일')
  await expect(task(page, 'B의 일')).toContainText('담당자 없음')
})

test('이름을 바꾸고 나갈 수 있다', async ({ page }) => {
  await go(page, '설정')
  await page.getByRole('button', { name: '다른 이름 고르기' }).click()
  await page.getByRole('button', { name: '팀원B', exact: true }).click()
  await expect(page.getByRole('banner')).toContainText('팀원B')
  await go(page, '설정')
  await page.getByRole('button', { name: '이 기기에서 나가기' }).click()
  await expect(page.getByLabel('팀 코드')).toBeVisible()
})
