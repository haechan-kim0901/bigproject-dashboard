import { test } from 'node:test'
import assert from 'node:assert/strict'
import { CATEGORIES, hostOf, validateLink } from '../../js/lib/links.js'

test('http와 https 주소만 받는다', () => {
  for (const url of ['', 'javascript:alert(1)', 'file:///c:/a', 'https:example.com', 'teams.microsoft.com/a', 'https://', 'https://a b.com']) {
    assert.deepEqual(validateLink({ title: '자료', url }), { ok: false, message: 'http 또는 https로 시작하는 주소를 넣어 주세요.' }, url)
  }
  assert.deepEqual(validateLink({ title: ' 자료 ', url: ' HTTPS://example.com/a ', category: '논문' }).value, { title: '자료', url: 'HTTPS://example.com/a', category: '논문' })
})

test('제목이 비면 주소를 제목으로 쓴다', () => {
  assert.equal(validateLink({ title: ' ', url: 'https://example.com/a', category: '기사' }).value.title, 'https://example.com/a')
  assert.equal(validateLink({ title: '', url: `https://example.com/${'a'.repeat(300)}`, category: '기사' }).value.title.length, 200)
})

test('저장소가 받지 않는 길이는 먼저 알린다', () => {
  assert.equal(validateLink({ title: 'a'.repeat(201), url: 'https://example.com' }).message, '제목은 200자까지 입력할 수 있어요.')
  assert.equal(validateLink({ title: '', url: `https://example.com/${'a'.repeat(2000)}` }).message, '주소가 너무 길어요. 2000자까지 넣을 수 있어요.')
})

test('어느 사이트인지 보여준다', () => {
  assert.equal(hostOf('https://www.example.com/a?b=1'), 'example.com')
})

test('자료 종류를 꼭 고르게 한다', () => {
  assert.equal(validateLink({ title: '', url: 'https://example.com', category: '' }).message, '자료 종류를 골라 주세요.')
  assert.ok(['기사', '논문', '기타'].every((name) => CATEGORIES.includes(name)))
})
