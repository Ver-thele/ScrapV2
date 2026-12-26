-- 스크랩 v2 · 0006_events · SPEC §8.12 사용 지표(LOG)
-- DB 스키마는 One-way door(SPEC §2). 2026-12-26 사용자 승인으로 추가한다.
-- 기존 테이블은 바꾸지 않는다. 지우거나 옮기지 않는 기록만 쌓는다:
-- 상품이 휴지통에서 영구 삭제되거나(TR-4) 계정으로 합쳐져도(§4.1) 이벤트 행은 그대로라 누적 수가 줄지 않는다.
-- 사용자 수는 coalesce(devices.merged_into, events.device_id)로 센다(LOG-9, docs/METRICS.md).

-- ─────────────────────────────────────────────────────────────
-- events
-- ─────────────────────────────────────────────────────────────
create table public.events (
  id bigint generated always as identity primary key,
  device_id uuid not null references public.devices(id) on delete cascade,
  name text not null,
  props jsonb not null default '{}'::jsonb,
  -- 한 번만 셀 이벤트(guest_started·signed_up). 그 밖에는 null이라 unique에 걸리지 않는다.
  dedupe_key text,
  occurred_at timestamptz not null default now(),

  constraint events_name_check check (name ~ '^[a-z_]{1,40}$'),
  constraint events_props_check check (jsonb_typeof(props) = 'object' and octet_length(props::text) <= 2048),
  constraint events_dedupe_unique unique (device_id, dedupe_key)
);

create index events_name_occurred_idx on public.events (name, occurred_at);
create index events_device_occurred_idx on public.events (device_id, occurred_at);

-- RLS 켜고 정책 없음 → 서버(service_role)만 접근(0001·0002와 같은 방식)
alter table public.events enable row level security;
grant select, insert on table public.events to service_role;
grant usage, select on all sequences in schema public to service_role;
revoke all on table public.events from anon, authenticated;

-- ─────────────────────────────────────────────────────────────
-- 지난 기록 채우기(props.backfill = true). 이미 영구 삭제된 상품은 되살릴 수 없어 출시 전 수치는 실제보다 적을 수 있다.
-- ─────────────────────────────────────────────────────────────

-- LOG-4 product_saved: 남아 있는 상품(휴지통 포함) 하나에 한 줄. 담은 경로는 알 수 없다.
insert into public.events (device_id, name, props, occurred_at)
select p.device_id,
       'product_saved',
       jsonb_build_object('backfill', true, 'kind', case when p.source = 'screenshot' then 'screenshot' else 'link' end),
       p.created_at
from public.products p;

-- LOG-3 signed_up: 계정마다 한 줄(계정 저장함 기기).
insert into public.events (device_id, name, props, dedupe_key, occurred_at)
select a.device_id, 'signed_up', jsonb_build_object('backfill', true), 'signed_up', a.created_at
from public.accounts a
on conflict (device_id, dedupe_key) do nothing;

-- LOG-2 guest_started: 기기의 첫 상품 저장 시각. 그때 이미 계정 저장함이었던 기기는 뺀다.
insert into public.events (device_id, name, props, dedupe_key, occurred_at)
select f.device_id, 'guest_started', jsonb_build_object('backfill', true), 'guest_started', f.first_at
from (
  select device_id, min(created_at) as first_at
  from public.products
  group by device_id
) f
left join public.accounts a on a.device_id = f.device_id
where a.device_id is null or a.created_at > f.first_at
on conflict (device_id, dedupe_key) do nothing;
