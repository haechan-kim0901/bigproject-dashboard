import { createMemoryStore } from './store/memory.js'

const DEMO_CODE = 'demo'
const SESSION_KEY = 'dashboard.demo'
const id = (n) => `00000000-0000-4000-8000-9${String(n).padStart(11, '0')}`

const members = [
  { id: id(1), name: '팀원A', role: '데이터 분석', sort: 1 },
  { id: id(2), name: '팀원B', role: '인프라', sort: 2 },
]

const sample = (n, title, over = {}) => ({
  id: id(100 + n), title, assignee_id: null, for_all: false, due_date: null, field: null, status: 'todo',
  blocked: false, blocked_reason: '', created_at: `2026-12-28T00:00:0${n}Z`, completed_at: null, ...over,
})

const tasks = [
  sample(1, '과제 후보 의견 모으기', { assignee_id: id(1), field: '기타', status: 'done', completed_at: '2026-12-28T00:30:00Z' }),
  sample(2, '조별 과제 정의서 초안 쓰기', { assignee_id: id(2), field: '제안전략 수립', status: 'doing', due_date: '2026-12-30' }),
  sample(3, '활용할 공공데이터 찾기', { assignee_id: id(1), field: '데이터 수집 및 분석', status: 'doing', due_date: '2026-12-29', blocked: true, blocked_reason: '원하는 기간의 데이터가 없음' }),
  sample(4, '경쟁사 서비스 살펴보기', { field: '제안전략 수립' }),
]

const links = [
  { id: id(201), title: '회의록 모음 (예시)', category: '회의·발표', url: 'https://example.com/minutes', created_at: '2026-12-27T00:00:01Z' },
  { id: id(202), title: '발표 자료 폴더 (예시)', category: '회의·발표', url: 'https://example.com/slides', created_at: '2026-12-27T00:00:02Z' },
]

const session = {
  get: () => sessionStorage.getItem(SESSION_KEY) === '1',
  set: (on) => (on ? sessionStorage.setItem(SESSION_KEY, '1') : sessionStorage.removeItem(SESSION_KEY)),
}

export const createDemoStore = () => {
  const store = createMemoryStore({
    code: DEMO_CODE,
    session,
    data: { settings: [{ id: 1, team_name: '예시 조' }], members, tasks, links },
  })
  window.__store = store
  return store
}
