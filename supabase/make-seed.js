// js/lib/seed.js로 002_seed.sql을 만든다: node supabase/make-seed.js
import { writeFile } from 'node:fs/promises'
import { DELIVERABLES, SCRUM_ENTRIES, STAGES, WEEKS } from '../js/lib/seed.js'

const literal = (value) => {
  if (value === null) return 'null'
  if (typeof value === 'string') return `'${value.replaceAll("'", "''")}'`
  return String(value)
}

const insert = (table, rows) => {
  const columns = Object.keys(rows[0])
  const values = rows.map((row) => `  (${columns.map((column) => literal(row[column])).join(', ')})`)
  return `insert into public.${table} (${columns.join(', ')}) values\n${values.join(',\n')};\n`
}

export const seedSql = () => [
  '-- js/lib/seed.js에서 만든 파일이다. 직접 고치지 않는다.\n',
  insert('settings', [{ id: 1, team_name: '우리 조' }]),
  insert('stages', STAGES),
  insert('weeks', WEEKS),
  insert('deliverables', DELIVERABLES),
  insert('scrum_entries', SCRUM_ENTRIES),
].join('\n')

if (import.meta.main) await writeFile(new URL('./migrations/002_seed.sql', import.meta.url), seedSql())
