const RETRY_MS = [2_000, 5_000, 10_000, 30_000]

// 한 번에 하나만 읽는다. 읽는 중에 들어온 요청은 모아서 끝난 뒤 한 번 더 읽는다.
export const createLoader = ({ load, onData, onError, retryMs = RETRY_MS }) => {
  let current = null
  let queued = null
  let failures = 0
  let timer = null
  let stopped = false

  const run = async () => {
    clearTimeout(timer)
    try {
      const data = await load()
      if (stopped) return
      failures = 0
      onData(data)
    } catch (error) {
      if (stopped) return
      timer = setTimeout(retry, retryMs[Math.min(failures, retryMs.length - 1)])
      failures += 1
      onError(error)
    }
  }

  const retry = () => request()

  // 새 요청이 오면 재시도 간격을 처음부터 다시 센다.
  const refresh = () => {
    failures = 0
    return request()
  }

  const request = () => {
    if (stopped) return Promise.resolve()
    if (!current) {
      current = run().finally(() => { current = null })
      return current
    }
    queued ??= current.then(() => {
      queued = null
      return request()
    })
    return queued
  }

  return {
    refresh,
    stop() {
      stopped = true
      clearTimeout(timer)
    },
  }
}
