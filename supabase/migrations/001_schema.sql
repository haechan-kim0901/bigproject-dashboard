-- 표, 권한, 실시간 알림. 공용 계정 id는 배포할 때 private.team_account에 따로 넣는다.

create schema if not exists private;
revoke all on schema private from public;

create table private.team_account (
  user_id uuid primary key references auth.users (id) on delete cascade
);
alter table private.team_account enable row level security;

create function private.is_team() returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from private.team_account where user_id = (select auth.uid()))
$$;
revoke all on function private.is_team() from public;
grant usage on schema private to authenticated;
grant execute on function private.is_team() to authenticated;

create table public.settings (
  id smallint primary key check (id = 1),
  team_name text not null check (char_length(btrim(team_name)) between 1 and 30)
);

create table public.members (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 30),
  role text not null default '' check (char_length(role) <= 30),
  sort integer not null default 0
);

create table public.stages (
  key text primary key,
  title text not null,
  sort integer not null,
  review_status text not null default 'before' check (review_status in ('before', 'reviewing', 'revise', 'approved'))
);

create table public.weeks (
  no smallint primary key check (no between 1 and 8),
  stage_key text not null references public.stages (key),
  start_date date not null,
  end_date date not null,
  due_date date not null,
  due_time time,
  submitted boolean not null default false,
  coaching_note text not null default '' check (char_length(coaching_note) <= 2000),
  check (start_date <= end_date)
);

create table public.deliverables (
  id uuid primary key default gen_random_uuid(),
  week_no smallint not null references public.weeks (no),
  title text not null,
  optional boolean not null default false,
  done boolean not null default false,
  sort integer not null
);

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 1 and 200),
  assignee_id uuid references public.members (id) on delete set null,
  due_date date,
  field text check (char_length(field) <= 50),
  status text not null default 'todo' check (status in ('todo', 'doing', 'done')),
  blocked boolean not null default false,
  blocked_reason text not null default '' check (char_length(blocked_reason) <= 200),
  created_at timestamptz not null default now(),
  completed_at timestamptz
);

create table public.scrum_entries (
  id uuid primary key default gen_random_uuid(),
  week_no smallint not null references public.weeks (no),
  field text not null,
  done_text text not null default '' check (char_length(done_text) <= 5000),
  next_text text not null default '' check (char_length(next_text) <= 5000),
  issue_text text not null default '' check (char_length(issue_text) <= 5000),
  unique (week_no, field)
);

create table public.links (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 1 and 200),
  url text not null check (url ~* '^https?://' and char_length(url) <= 2000),
  created_at timestamptz not null default now()
);

create index deliverables_week_no_idx on public.deliverables (week_no);
create index tasks_assignee_id_idx on public.tasks (assignee_id);
create index weeks_stage_key_idx on public.weeks (stage_key);

-- 앱이 실제로 쓰는 권한만 준다. 일정 틀은 고칠 수만 있고 더하거나 지울 수 없다.
do $$
declare
  name text;
begin
  foreach name in array array['settings', 'members', 'stages', 'weeks', 'deliverables', 'tasks', 'scrum_entries', 'links'] loop
    execute format('alter table public.%I enable row level security', name);
    execute format('revoke all on public.%I from anon, authenticated', name);
    execute format('grant select, update on public.%I to authenticated', name);
    execute format('create policy team_select on public.%I for select to authenticated using ((select private.is_team()))', name);
    execute format('create policy team_update on public.%I for update to authenticated using ((select private.is_team())) with check ((select private.is_team()))', name);
    execute format('alter publication supabase_realtime add table public.%I', name);
  end loop;
  foreach name in array array['members', 'tasks', 'links'] loop
    execute format('grant insert, delete on public.%I to authenticated', name);
    execute format('create policy team_insert on public.%I for insert to authenticated with check ((select private.is_team()))', name);
    execute format('create policy team_delete on public.%I for delete to authenticated using ((select private.is_team()))', name);
  end loop;
end
$$;
