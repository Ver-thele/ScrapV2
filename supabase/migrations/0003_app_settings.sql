-- 스크랩 v2 · 0003_app_settings
-- 다시 배포하지 않고 바꾸는 운영 설정. 서버(service_role)만 읽고, 브라우저 역할은 막는다.

create table if not exists public.app_settings (
  key        text primary key,
  value      text not null,
  updated_at timestamptz not null default now()
);

alter table public.app_settings enable row level security;

grant select on table public.app_settings to service_role;
revoke all on table public.app_settings from anon, authenticated;

-- 아이폰 단축어 iCloud 링크(배포용 "찜에 담기", 기기 코드 비움 + 가져오기 질문).
-- 나중에 링크가 바뀌면 Table Editor에서 value만 고치면 된다(1분 안에 반영).
insert into public.app_settings (key, value)
values ('ios_shortcut_url', 'https://www.icloud.com/shortcuts/fc88b37a813f458a95942b19adf32844')
on conflict (key) do update set value = excluded.value, updated_at = now();
