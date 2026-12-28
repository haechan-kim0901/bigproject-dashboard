import { DELIVERABLES, SCRUM_ENTRIES, STAGES, WEEKS } from '../lib/seed.js'
import { StoreError } from './errors.js'

const KEY_COLUMN = { weeks: 'no', stages: 'key' }
const keyOf = (table) => KEY_COLUMN[table] ?? 'id'

const EMPTY = {
  settings: [{ id: 1, team_name: '우리 조' }],
  members: [],
  stages: STAGES,
  weeks: WEEKS,
  deliverables: DELIVERABLES,
  tasks: [],
  scrum_entries: SCRUM_ENTRIES,
  links: [],
}

const DEFAULTS = {
  members: { role: '', sort: 0 },
  tasks: { assignee_id: null, due_date: null, field: null, status: 'todo', blocked: false, blocked_reason: '', completed_at: null },
}

const noSession = { get: () => false, set: () => {} }

export const createMemoryStore = ({ code, data = {}, now = () => new Date(), session = noSession }) => {
  let tables = structuredClone({ ...EMPTY, ...data })
  let signedIn = session.get()
  let nextFailure = null
  const listeners = new Set()

  const setSignedIn = (value) => {
    signedIn = value
    session.set(value)
  }

  const beginWrite = () => {
    const kind = nextFailure
    nextFailure = null
    if (kind) throw new StoreError(kind)
  }

  const commit = (nextTables) => {
    tables = nextTables
    listeners.forEach(({ onChange }) => onChange())
  }

  return {
    async signIn(input) {
      if (input !== code) throw new StoreError('code')
      setSignedIn(true)
    },
    async signOut() { setSignedIn(false) },
    async hasSession() { return signedIn },
    async loadAll() {
      const { settings, ...rest } = structuredClone(tables)
      return { settings: settings[0], ...rest }
    },
    async insert(table, row) {
      beginWrite()
      const saved = { id: crypto.randomUUID(), created_at: now().toISOString(), ...DEFAULTS[table], ...row }
      commit({ ...tables, [table]: [...tables[table], saved] })
      return structuredClone(saved)
    },
    async update(table, key, patch) {
      beginWrite()
      const matches = (row) => row[keyOf(table)] === key
      const current = tables[table].find(matches)
      if (!current) throw new StoreError('denied')
      const saved = { ...current, ...patch }
      commit({ ...tables, [table]: tables[table].map((row) => (matches(row) ? saved : row)) })
      return structuredClone(saved)
    },
    async remove(table, key) {
      beginWrite()
      const remaining = { ...tables, [table]: tables[table].filter((row) => row[keyOf(table)] !== key) }
      const tasks = table === 'members'
        ? remaining.tasks.map((task) => (task.assignee_id === key ? { ...task, assignee_id: null } : task))
        : remaining.tasks
      commit({ ...remaining, tasks })
    },
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    failNext(kind) { nextFailure = kind },
  }
}
