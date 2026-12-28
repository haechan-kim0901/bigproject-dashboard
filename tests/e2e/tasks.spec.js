import { expect, test } from '@playwright/test'
import { column, enter, go, task } from './helpers.js'

test.beforeEach(async ({ page }) => {
  await enter(page)
  await go(page, '할 일')
})

const add = async (page, title) => {
  await page.getByLabel('새 할 일').fill(title)
  await page.getByLabel('새 할 일').press('Enter')
  await expect(task(page, title)).toBeVisible()
}

test('제목만으로 추가하고 이어서 입력할 수 있다', async ({ page }) => {
  await add(page, '자료 찾기')
  await expect(column(page, '예정').getByRole('article', { name: '자료 찾기' })).toBeVisible()
  await expect(page.getByLabel('새 할 일')).toHaveValue('')
  await expect(page.getByLabel('새 할 일')).toBeFocused()
})

test('빈 제목은 추가되지 않는다', async ({ page }) => {
  await page.getByRole('button', { name: '추가', exact: true }).click()
  await expect(page.getByText('할 일을 입력해 주세요.')).toBeVisible()
})

test('상태를 바꾸면 칸과 홈의 개수가 바뀐다', async ({ page }) => {
  await go(page, '홈')
  const done = page.getByRole('link', { name: /^완료/ })
  const before = Number((await done.innerText()).match(/\d+/)[0])
  await go(page, '할 일')
  await add(page, '자료 찾기')
  await task(page, '자료 찾기').getByLabel('상태').selectOption('done')
  await expect(column(page, '완료').getByRole('article', { name: '자료 찾기' })).toBeVisible()
  await go(page, '홈')
  await expect(done).toContainText(String(before + 1))
})

test('막힘과 이유가 홈에 나타난다', async ({ page }) => {
  await add(page, '자료 찾기')
  await task(page, '자료 찾기').getByLabel('막힘').check()
  await task(page, '자료 찾기').getByLabel('막힌 이유').fill('권한 없음')
  await task(page, '자료 찾기').getByRole('button', { name: '이유 저장' }).click()
  await expect(page.getByText('저장했어요.')).toBeVisible()
  await go(page, '홈')
  await expect(page.getByRole('region', { name: '막힌 일' }).getByRole('listitem').filter({ hasText: '자료 찾기' })).toContainText('권한 없음')
})

test('내 것만 보기', async ({ page }) => {
  await page.evaluate(async () => {
    const { members } = await window.__store.loadAll()
    await window.__store.insert('tasks', { title: 'B의 일', assignee_id: members.find((m) => m.name === '팀원B').id })
  })
  await expect(task(page, 'B의 일')).toBeVisible()
  await page.getByLabel('내 것만 보기').check()
  await expect(task(page, 'B의 일')).toHaveCount(0)
})

test('내용을 고칠 수 있다', async ({ page }) => {
  await add(page, '자료 찾기')
  await task(page, '자료 찾기').getByRole('button', { name: '수정' }).click()
  await page.getByLabel('할 일 제목').fill('자료 정리')
  await page.getByRole('button', { name: '저장', exact: true }).click()
  await expect(task(page, '자료 정리')).toBeVisible()
  await expect(task(page, '자료 찾기')).toHaveCount(0)
})

test('고치는 동안 다른 조원이 바꾼 값은 되돌리지 않는다', async ({ page }) => {
  await add(page, '자료 찾기')
  await task(page, '자료 찾기').getByRole('button', { name: '수정' }).click()
  await page.getByLabel('할 일 제목').fill('자료 정리')
  await page.evaluate(async () => {
    const { tasks } = await window.__store.loadAll()
    await window.__store.update('tasks', tasks.find((t) => t.title === '자료 찾기').id, { due_date: '2026-12-30' })
  })
  await page.getByRole('button', { name: '저장', exact: true }).click()
  await expect(task(page, '자료 정리')).toContainText('12/30')
})

test('확인해야 삭제된다', async ({ page }) => {
  await add(page, '자료 찾기')
  page.once('dialog', (dialog) => dialog.dismiss())
  await task(page, '자료 찾기').getByRole('button', { name: '삭제' }).click()
  await expect(task(page, '자료 찾기')).toBeVisible()
  page.once('dialog', (dialog) => dialog.accept())
  await task(page, '자료 찾기').getByRole('button', { name: '삭제' }).click()
  await expect(task(page, '자료 찾기')).toHaveCount(0)
})

test('입력 중에 다른 조원이 고쳐도 입력이 유지된다', async ({ page }) => {
  const input = page.getByLabel('새 할 일')
  await input.pressSequentially('작성 중')
  await page.evaluate(() => window.__store.insert('tasks', { title: '다른 조원' }))
  await page.waitForTimeout(300)
  await expect(input).toHaveValue('작성 중')
  await expect(input).toBeFocused()
  await input.pressSequentially('인 글')
  await input.press('Enter')
  await expect(task(page, '작성 중인 글')).toBeVisible()
  await expect(task(page, '다른 조원')).toBeVisible()
})

test('쓰던 글은 다른 메뉴에 다녀와도 남는다', async ({ page }) => {
  await page.getByLabel('새 할 일').fill('쓰던 글')
  await go(page, '홈')
  await go(page, '할 일')
  await expect(page.getByLabel('새 할 일')).toHaveValue('쓰던 글')
})

test('저장에 실패하면 알리고 입력을 남긴다', async ({ page }) => {
  await page.evaluate(() => window.__store.failNext('network'))
  await page.getByLabel('새 할 일').fill('자료 찾기')
  await page.getByLabel('새 할 일').press('Enter')
  await expect(page.getByText('저장하지 못했어요. 인터넷 연결을 확인해 주세요.')).toBeVisible()
  await expect(page.getByLabel('새 할 일')).toHaveValue('자료 찾기')
  await expect(task(page, '자료 찾기')).toHaveCount(0)
})

test('체크 저장에 실패하면 체크가 되돌아간다', async ({ page }) => {
  await add(page, '자료 찾기')
  await page.evaluate(() => window.__store.failNext('network'))
  await task(page, '자료 찾기').getByLabel('막힘').click()
  await expect(page.getByText('저장하지 못했어요. 인터넷 연결을 확인해 주세요.')).toBeVisible()
  await expect(task(page, '자료 찾기').getByLabel('막힘')).not.toBeChecked()
})

test('수정을 취소하면 쓰던 내용을 버린다', async ({ page }) => {
  await add(page, '자료 찾기')
  await task(page, '자료 찾기').getByRole('button', { name: '수정' }).click()
  await page.getByLabel('할 일 제목').fill('버릴 제목')
  await page.getByRole('button', { name: '취소' }).click()
  await task(page, '자료 찾기').getByRole('button', { name: '수정' }).click()
  await expect(page.getByLabel('할 일 제목')).toHaveValue('자료 찾기')
})
