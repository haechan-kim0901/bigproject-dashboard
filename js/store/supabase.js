import { StoreError } from './errors.js'
import { keyOf } from './keys.js'

const TABLES = ['settings', 'members', 'stages', 'weeks', 'deliverables', 'tasks', 'scrum_entries', 'links']
const DEBOUNCE_MS = 200
const JOIN_MS = 10_000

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

// 저장소는 시각을 17:00:00으로 준다. 화면은 17:00을 쓴다.
const clean = (table, row) => (table === 'weeks' && row.due_time ? { ...row, due_time: row.due_time.slice(0, 5) } : row)

export const createSupabaseStore = ({ client, teamEmail, debounceMs = DEBOUNCE_MS, joinMs = JOIN_MS }) => {
  let channels = 0
  const queues = new Map()

  // 로그인 갱신이 잠시 실패하면 supabase-js는 로그인하지 않은 요청을 보내 거부당한다. 접속이 끝난 것과 구분한다.
  const refused = async (failure) => {
    const { error } = await client.auth.getSession()
    return error && isNetwork(error, error.status) ? new StoreError('network', error.message, { cause: error }) : failure
  }

  const run = async (query) => {
    const { data, error, status } = await query
    if (!error) return data
    const failure = dataError(error, status)
    throw failure.kind === 'denied' ? await refused(failure) : failure
  }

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
      // 이 기기의 로그인 정보는 서버에 닿지 못해도 지워진다.
      if (error && !isNetwork(error, error.status)) throw dataError(error, error.status)
    },
    async hasSession() {
      const { data, error } = await client.auth.getSession()
      return Boolean(data.session) || Boolean(error && isNetwork(error, error.status))
    },
    async loadAll() {
      const results = await Promise.all(TABLES.map((table) => run(client.from(table).select('*'))))
      const { settings, ...rest } = Object.fromEntries(TABLES.map((table, i) => [table, results[i].map((row) => clean(table, row))]))
      // 등록되지 않은 계정은 오류 대신 빈 표를 받는다.
      if (!settings.length) throw await refused(new StoreError('denied'))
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
      let last = null
      // 재접속은 약 1초마다 되풀이되므로 상태가 바뀔 때만 알린다.
      const report = (status) => {
        clearTimeout(joinTimer)
        if (stopped || status === last) return
        last = status
        onStatus(status)
      }
      // 서버가 아무 답도 하지 않으면 supabase-js는 알려주지 않는다.
      const joinTimer = setTimeout(() => report('offline'), joinMs)
      channels += 1
      const channel = client.channel(`dashboard-${channels}`, { config: { postgres_changes_options: { wait: true } } })
        .on('postgres_changes', { event: '*', schema: 'public' }, () => {
          clearTimeout(timer)
          timer = setTimeout(onChange, debounceMs)
        })
        .subscribe((status) => report(status === 'SUBSCRIBED' ? 'online' : 'offline'))
      return () => {
        stopped = true
        clearTimeout(timer)
        clearTimeout(joinTimer)
        client.removeChannel(channel)
      }
    },
  }
}
