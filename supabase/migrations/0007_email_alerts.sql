-- 스크랩 v2 · 0007_email_alerts · SPEC §8.13 이메일 알림(MAIL)
-- DB 스키마는 One-way door(SPEC §2). 팀원 모두 동의한 뒤에 Supabase에서 돌린다.
-- 기존 테이블은 accounts에 칸 두 개만 더한다. 이메일 주소는 여기에도 두지 않는다(Supabase Auth만 보관).

-- ─────────────────────────────────────────────────────────────
-- accounts: 알림을 켠 시각과 메일의 '알림 끄기' 링크 값
-- ─────────────────────────────────────────────────────────────
alter table public.accounts
  -- null이면 꺼짐(기본값). 사용자가 설정에서 직접 켠 시각을 남긴다(MAIL-1)
  add column email_alerts_at timestamptz,
  -- 로그인 없이 알림을 끄는 데만 쓰는 값(MAIL-8)
  add column email_alerts_token uuid not null default gen_random_uuid();

create unique index accounts_email_alerts_token_idx on public.accounts (email_alerts_token);

-- ─────────────────────────────────────────────────────────────
-- email_sends: 상품 하나에 같은 알림은 한 번(MAIL-5)
-- 보내기 전에 행을 먼저 넣고(claim), 성공하면 sent_at을 채운다. 예약 실행이 두 번 돌아도 두 번 보내지 않는다.
-- 상품이 영구 삭제되면 같이 지워진다. 누적 수는 events(email_sent)로 센다.
-- ─────────────────────────────────────────────────────────────
create table public.email_sends (
  id uuid primary key default gen_random_uuid(),
  device_id uuid not null references public.devices(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  kind text not null,
  created_at timestamptz not null default now(),
  sent_at timestamptz,

  constraint email_sends_kind_check check (kind in ('sale_ending', 'saved_reminder')),
  constraint email_sends_once_unique unique (product_id, kind)
);

create index email_sends_device_idx on public.email_sends (device_id);

-- RLS 켜고 정책 없음 → 서버(service_role)만 접근(0001·0002와 같은 방식)
alter table public.email_sends enable row level security;
grant select, insert, update, delete on table public.email_sends to service_role;
revoke all on table public.email_sends from anon, authenticated;
