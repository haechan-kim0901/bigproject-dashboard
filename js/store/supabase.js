import { StoreError } from './errors.js'
import { keyOf } from './keys.js'

const TABLES = ['settings', 'members', 'stages', 'weeks', 'deliverables', 'tasks', 'scrum_entries', 'links']
const DEBOUNCE_MS = 200

const isNetwork = (error, status) => status === 0 || error.name === 'AuthRetryableFetchError'

const dataError = (error, status) => {
  if (isNetwork(error, status)) return new StoreError('network', error.message, { cause: error })
  if (status === 401 || status === 403 || error.code === '42501') return new StoreError('denied', error.message, { cause: error })
  return new StoreError('unknown', error.message, { cause: error })
}

const signInError = (error) => {
  if (isNetwork(error, error.status)) return new StoreError('network', error.message, { cause: error })
  if (error.code === 'invalid_credentials') return new StoreError('code', error.message, { cause: error })
  if (error.status === 429) return new StoreError('limit', error.message, { cause: error })
  return new StoreError('unknown', error.message, { cause: error })
}

const run = async (query) => {
  const { data, error, status } = await query
  if (error) throw dataError(error, status)
  return data
}

// 저장소는 시각을 17:00:00으로 준다. 화면은 17:00을 쓴다.
const clean = (table, row) => (table === 'weeks' && row.due_time ? { ...row, due_time: row.due_time.slice(0, 5) } : row)

export const createSupabaseStore = ({ client, teamEmail, debounceMs = DEBOUNCE_MS }) => {
  let channels = 0
  const queues = new Map()

  // 같은 행의 저장은 앞선 저장이 끝난 뒤에 보내야 마지막에 누른 값이 남는다.
  const inTurn = (name, action) => {
    const result = (queues.get(name) ?? Promise.resolve()).then(action)
    const settled = result.catch(() => {}).then(() => {
      if (queues.get(name) === settled) queues.delete(name)
    })
    queues.set(name, settled)
    return result
  }

  return {
    async signIn(code) {
      const { error } = await client.auth.signInWithPassword({ email: teamEmail, password: code })
      if (error) throw signInError(error)
    },
    // 기본값(global)은 같은 계정을 쓰는 조원 모두를 내보낸다.
    async signOut() {
      const { error } = await client.auth.signOut({ scope: 'local' })
      if (error) throw dataError(error, error.status)
    },
    async hasSession() {
      const { data, error } = await client.auth.getSession()
      return Boolean(data.session) || Boolean(error && isNetwork(error, error.status))
    },
    async loadAll() {
      const results = await Promise.all(TABLES.map((table) => run(client.from(table).select('*'))))
      const { settings, ...rest } = Object.fromEntries(TABLES.map((table, i) => [table, results[i].map((row) => clean(table, row))]))
      // 등록되지 않은 계정은 오류 대신 빈 표를 받는다.
      if (!settings.length) throw new StoreError('denied')
      return { settings: settings[0], ...rest }
    },
    async insert(table, row) {
      const [saved] = await run(client.from(table).insert(row).select())
      return clean(table, saved)
    },
    update: (table, key, patch) => inTurn(`${table}:${key}`, async () => {
      const [saved] = await run(client.from(table).update(patch).eq(keyOf(table), key).select())
      if (!saved) throw new StoreError('denied')
      return clean(table, saved)
    }),
    remove: (table, key) => inTurn(`${table}:${key}`, async () => {
      await run(client.from(table).delete().eq(keyOf(table), key))
    }),
    // 삭제 알림에는 권한 규칙이 적용되지 않으므로 알림 내용은 쓰지 않고 다시 읽게만 한다.
    subscribe({ onChange, onStatus }) {
      let timer = null
      let stopped = false
      channels += 1
      const channel = client.channel(`dashboard-${channels}`)
        .on('postgres_changes', { event: '*', schema: 'public' }, () => {
          clearTimeout(timer)
          timer = setTimeout(onChange, debounceMs)
        })
        .subscribe((status) => {
          if (!stopped) onStatus(status === 'SUBSCRIBED' ? 'online' : 'offline')
        })
      return () => {
        stopped = true
        clearTimeout(timer)
        client.removeChannel(channel)
      }
    },
  }
}
