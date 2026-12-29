// 화면 확인용 로컬 서버. 이 컴퓨터에서만 접속할 수 있다.
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = join(fileURLToPath(import.meta.url), '..', '..') + sep
const PORT = Number(process.env.PORT ?? 4173)
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2' }

createServer(async (request, response) => {
  const { pathname } = new URL(request.url, 'http://localhost')
  try {
    const file = normalize(join(ROOT, decodeURIComponent(pathname === '/' ? '/index.html' : pathname)))
    if (!file.startsWith(ROOT)) throw new Error('outside root')
    const body = await readFile(file)
    response.writeHead(200, { 'content-type': `${TYPES[extname(file)] ?? 'application/octet-stream'}; charset=utf-8`, 'cache-control': 'no-store' })
    response.end(body)
  } catch {
    response.writeHead(404).end('not found')
  }
}).listen(PORT, '127.0.0.1')
