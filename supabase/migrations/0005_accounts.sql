-- 스크랩 v2 · 0005_accounts · SPEC §4.1 이메일 계정(선택)
-- DB 스키마는 One-way door(SPEC §2). 2026-12-21 사용자 승인으로 추가한다.
-- 계정은 Supabase Auth(auth.users)가 갖고, 여기서는 "계정 → 저장함 기기" 연결만 둔다.
-- 비밀번호는 Supabase Auth가 보관한다. 이 테이블에는 이메일도 비밀번호도 두지 않는다.

-- ─────────────────────────────────────────────────────────────
-- devices.merged_into: 계정 저장함으로 합쳐진 기기는 그 기기를 가리킨다.
-- 아이폰 단축어(x-scrap-code)에 남은 옛 코드는 합쳐진 저장함으로 이어 담는다(§7.3).
-- ─────────────────────────────────────────────────────────────
alter table public.devices
  add column merged_into uuid references public.devices(id) on delete set null;

alter table public.devices
  add constraint devices_merged_into_check check (merged_into is null or merged_into <> id);

-- ─────────────────────────────────────────────────────────────
-- accounts: 계정 하나 = 저장함(기기) 하나
-- ─────────────────────────────────────────────────────────────
create table public.accounts (
  user_id uuid primary key references auth.users(id) on delete cascade,
  device_id uuid not null unique references public.devices(id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table public.accounts enable row level security;

-- ─────────────────────────────────────────────────────────────
-- merge_devices: p_from 기기의 상품·일정·확인한 알림을 p_to로 옮긴다(한 트랜잭션).
-- 같은 링크 상품은 p_to 것을 남기고 p_from 것은 지운다(TR-5와 같은 기준).
-- 썸네일 경로는 <p_to>/<파일 이름>으로 바꾼다. 파일 복사는 서버가 이 함수 전에 끝낸다.
-- 돌려주는 값: 옮긴 상품·일정 수, 중복으로 지운 상품의 썸네일 경로(서버가 파일을 지운다).
-- ─────────────────────────────────────────────────────────────
create or replace function public.merge_devices(p_from uuid, p_to uuid)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_dropped text[];
  v_products integer;
  v_triggers integer;
begin
  if p_from = p_to then
    return jsonb_build_object('products', 0, 'triggers', 0, 'dropped_image_paths', '[]'::jsonb);
  end if;

  with dropped as (
    delete from public.products s
    where s.device_id = p_from
      and s.url is not null
      and exists (select 1 from public.products t where t.device_id = p_to and t.url = s.url)
    returning s.image_path
  )
  select coalesce(array_agg(image_path) filter (where image_path is not null), '{}') into v_dropped from dropped;

  update public.products
  set device_id = p_to,
      image_path = case
        when image_path is null then null
        else p_to::text || substr(image_path, position('/' in image_path))
      end
  where device_id = p_from;
  get diagnostics v_products = row_count;

  update public.triggers set device_id = p_to where device_id = p_from;
  get diagnostics v_triggers = row_count;

  insert into public.alert_dismissals (device_id, alert_key, dismissed_at)
  select p_to, alert_key, dismissed_at from public.alert_dismissals where device_id = p_from
  on conflict (device_id, alert_key) do nothing;
  delete from public.alert_dismissals where device_id = p_from;

  -- 옛 코드(아이폰 단축어)가 새 저장함으로 이어지게. 이미 p_from을 가리키던 기기도 따라온다.
  update public.devices set merged_into = p_to where id = p_from or merged_into = p_from;

  return jsonb_build_object('products', v_products, 'triggers', v_triggers, 'dropped_image_paths', to_jsonb(v_dropped));
end;
$$;

-- ─────────────────────────────────────────────────────────────
-- 권한: 서버(service_role)만. 브라우저 역할은 막는다(0002와 같은 방식).
-- ─────────────────────────────────────────────────────────────
grant select, insert, update, delete on table public.accounts to service_role;
revoke all on table public.accounts from anon, authenticated;

revoke all on function public.merge_devices(uuid, uuid) from public, anon, authenticated;
grant execute on function public.merge_devices(uuid, uuid) to service_role;
