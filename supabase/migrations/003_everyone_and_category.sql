-- 전원이 맡은 일과 자료 종류. 있던 자료는 그대로 두고 칸만 더한다.
alter table public.tasks
  add column for_all boolean not null default false,
  add constraint tasks_one_owner check (not (for_all and assignee_id is not null));

-- 종류의 목록은 앱(js/lib/links.js)에 있다. 이름을 바꿔도 저장소를 고치지 않도록 길이만 확인한다.
alter table public.links
  add column category text not null default '기타' check (char_length(btrim(category)) between 1 and 20);
