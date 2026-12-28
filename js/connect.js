import { createSupabaseStore } from './store/supabase.js'

const REQUEST_TIMEOUT_MS = 15_000

// 배포 파일은 전역 변수 supabase를 만드는 일반 script다. 예시 화면에서는 받지 않는다.
const loadLibrary = () => new Promise((resolve, reject) => {
  const script = document.createElement('script')
  script.src = new URL('./vendor/supabase.js', import.meta.url).href
  script.onload = resolve
  script.onerror = () => reject(new Error('supabase.js를 불러오지 못했습니다.'))
  document.head.append(script)
})

export const connectSupabase = async ({ url, publishableKey, teamEmail }) => {
  await loadLibrary()
  const client = window.supabase.createClient(url, publishableKey, {
    auth: { detectSessionInUrl: false },
    db: { timeout: REQUEST_TIMEOUT_MS },
  })
  return createSupabaseStore({ client, teamEmail })
}
