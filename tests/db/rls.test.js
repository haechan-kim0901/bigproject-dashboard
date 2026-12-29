import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { PGlite } from '@electric-sql/pglite'
import { DELIVERABLES, WEEKS } from '../../js/lib/seed.js'
import { seedSql } from '../../supabase/make-seed.js'

const TEAM = '11111111-1111-4111-8111-111111111111'
const STRANGER = '22222222-2222-4222-8222-222222222222'
const KEY = { settings: 'id', members: 'id', stages: 'key', weeks: 'no', deliverables: 'id', tasks: 'id', scrum_entries: 'id', links: 'id' }
const TABLES = Object.keys(KEY)
const NEW_ROWS = {
  members: `(name) values ('팀원A')`,
  tasks: `(title) values ('할 일')`,
  links: `(title, url) values ('자료', 'https://example.com')`,
}
const sqlFile = (name) => readFile(new URL(`../../supabase/migrations/${name}`, import.meta.url), 'utf8')

let db
let OLD_ROWS
before(async () => {
  db = await PGlite.create()
  // Supabase가 미리 갖춘 역할, 기본 권한, auth, publication을 흉내 낸다.
  await db.exec(`
    create role anon; create role authenticated;
    create schema auth; grant usage on schema auth, public to anon, authenticated;
    create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
    alter default privileges in schema public grant all on tables to anon, authenticated;
    create publication supabase_realtime;
  `)
  await db.exec(await sqlFile('001_schema.sql'))
  await db.exec(await sqlFile('002_seed.sql'))
  // 이미 쓰던 자료에 새 칸을 더해도 그대로 남아야 한다.
  await db.exec(`insert into public.tasks (title) values ('전부터 있던 일'); insert into public.links (title, url) values ('전부터 있던 자료', 'https://example.com/old')`)
  await db.exec(await sqlFile('003_everyone_and_category.sql'))
  OLD_ROWS = [(await db.query(`delete from public.tasks returning title, assignee_id, for_all`)).rows, (await db.query(`delete from public.links returning title, category`)).rows]
  await db.exec(`insert into auth.users values ('${TEAM}'), ('${STRANGER}'); insert into private.team_account values ('${TEAM}')`)
  // 빈 표로는 "0행"이 아무것도 증명하지 못하므로 한 줄씩 넣어 둔다.
  for (const [table, row] of Object.entries(NEW_ROWS)) await db.exec(`insert into public.${table} ${row}`)
})
after(() => db.close())

// 끝나면 되돌리므로 테스트끼리 영향을 주지 않는다.
const as = (role, uid, run) => db.transaction(async (tx) => {
  await tx.exec(`set local role ${role}; set local test.uid = '${uid}'`)
  const result = await run(tx)
  await tx.rollback()
  return result
})
const denied = (role, uid, sql) => assert.rejects(as(role, uid, (tx) => tx.query(sql)), /permission denied|row-level security/, sql)

for (const table of TABLES) {
  test(`로그인하지 않으면 ${table}에 접근할 수 없다`, async () => {
    await denied('anon', '', `select * from public.${table}`)
    await denied('anon', '', `insert into public.${table} default values`)
    await denied('anon', '', `update public.${table} set ${KEY[table]} = ${KEY[table]}`)
    await denied('anon', '', `delete from public.${table}`)
  })
}

test('등록되지 않은 계정은 읽지도 쓰지도 못한다', async () => {
  for (const table of TABLES) {
    assert.equal((await as('authenticated', STRANGER, (tx) => tx.query(`select * from public.${table}`))).rows.length, 0, table)
    assert.equal((await as('authenticated', STRANGER, (tx) => tx.query(`update public.${table} set ${KEY[table]} = ${KEY[table]}`))).affectedRows, 0, table)
  }
  for (const [table, row] of Object.entries(NEW_ROWS)) {
    await denied('authenticated', STRANGER, `insert into public.${table} ${row}`)
    assert.equal((await as('authenticated', STRANGER, (tx) => tx.query(`delete from public.${table}`))).affectedRows, 0, table)
    assert.equal((await as('authenticated', TEAM, (tx) => tx.query(`select * from public.${table}`))).rows.length, 1, table)
  }
})

test('팀 계정은 앱이 쓰는 일을 할 수 있다', async () => {
  await as('authenticated', TEAM, async (tx) => {
    for (const [table, row] of Object.entries(NEW_ROWS)) {
      const { rows } = await tx.query(`insert into public.${table} ${row} returning id`)
      assert.equal((await tx.query(`delete from public.${table} where id = $1`, [rows[0].id])).affectedRows, 1)
    }
    assert.equal((await tx.query(`update public.weeks set submitted = true where no = 1`)).affectedRows, 1)
    assert.equal((await tx.query(`update public.settings set team_name = '3조'`)).affectedRows, 1)
  })
})

test('팀 계정도 일정 틀은 지울 수 없다', async () => {
  for (const table of TABLES.filter((name) => !(name in NEW_ROWS))) {
    await denied('authenticated', TEAM, `delete from public.${table}`)
  }
})

test('팀 계정 목록은 앱에서 볼 수 없다', async () => {
  await denied('authenticated', TEAM, 'select * from private.team_account')
  await denied('anon', '', 'select private.is_team()')
})

test('조원을 지우면 할 일은 담당자 없이 남는다', async () => {
  await as('authenticated', TEAM, async (tx) => {
    const { rows: [member] } = await tx.query(`insert into public.members (name) values ('팀원A') returning id`)
    await tx.query(`insert into public.tasks (title, assignee_id) values ('맡은 일', $1)`, [member.id])
    await tx.query('delete from public.members where id = $1', [member.id])
    assert.deepEqual((await tx.query("select title, assignee_id from public.tasks where title = '맡은 일'")).rows, [{ title: '맡은 일', assignee_id: null }])
  })
})

test('잘못된 값은 저장소가 막는다', async () => {
  const bad = [
    `insert into public.tasks (title, status) values ('a', 'x')`,
    `insert into public.tasks (title) values ('   ')`,
    `insert into public.links (title, url) values ('a', 'javascript:alert(1)')`,
    `insert into public.links (title, url) values ('a', 'file:///c:/a')`,
    `insert into public.links (title, url, category) values ('a', 'https://example.com', ' ')`,
    `insert into public.tasks (title, for_all, assignee_id) values ('a', true, '${TEAM}')`,
    `update public.weeks set end_date = '2020-01-01' where no = 1`,
  ]
  for (const sql of bad) await assert.rejects(as('authenticated', TEAM, (tx) => tx.query(sql)), /check constraint/, sql)
})

test('일정이 앱의 원본과 같다', async () => {
  assert.equal((await sqlFile('002_seed.sql')).replaceAll('\r\n', '\n'), seedSql())
  const weeks = await db.query(`select no, due_date::text, left(due_time::text, 5) as due_time from public.weeks order by no`)
  assert.deepEqual(weeks.rows, WEEKS.map(({ no, due_date, due_time }) => ({ no, due_date, due_time })))
  const counts = await db.query(`select (select count(*)::int from public.stages) s, (select count(*)::int from public.scrum_entries) e, (select count(*)::int from public.deliverables) d`)
  assert.deepEqual(counts.rows[0], { s: 4, e: 37, d: DELIVERABLES.length })
})

test('여덟 표 모두 실시간으로 알린다', async () => {
  const { rows } = await db.query(`select tablename from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public'`)
  assert.deepEqual(rows.map((row) => row.tablename).sort(), [...TABLES].sort())
})

test('전에 쓰던 할 일과 자료는 새 칸이 생겨도 그대로 남는다', () => {
  assert.deepEqual(OLD_ROWS, [
    [{ title: '전부터 있던 일', assignee_id: null, for_all: false }],
    [{ title: '전부터 있던 자료', category: '기타' }],
  ])
})

test('팀 계정은 전원의 일과 자료 종류를 저장한다', async () => {
  await as('authenticated', TEAM, async (tx) => {
    assert.deepEqual((await tx.query(`insert into public.tasks (title, for_all) values ('다 함께', true) returning for_all, assignee_id`)).rows, [{ for_all: true, assignee_id: null }])
    assert.deepEqual((await tx.query(`insert into public.links (title, url, category) values ('a', 'https://example.com', '논문') returning category`)).rows, [{ category: '논문' }])
  })
})
