-- 스크랩 v2 · 0001_init · SPEC §5
-- DB 스키마는 One-way door(SPEC §2): 바꾸기 전에 묻고, 새 마이그레이션 파일로 바꾼다.
-- 시각은 timestamptz(UTC), 달력 날짜는 date(KST 기준). 둘을 섞지 않는다.

create extension if not exists pgcrypto;

-- ─────────────────────────────────────────────────────────────
-- devices: 기기 코드(sid 쿠키 값) = id
-- ─────────────────────────────────────────────────────────────
create table public.devices (
  id uuid primary key,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);

-- ─────────────────────────────────────────────────────────────
-- products
-- ─────────────────────────────────────────────────────────────
create table public.products (
  id uuid primary key default gen_random_uuid(),
  device_id uuid not null references public.devices(id) on delete cascade,
  source text not null,
  url text,
  name text not null,
  brand text,
  image_url text,
  image_path text,
  price integer not null check (price >= 0),
  original_price integer,
  category_main text not null,
  category_sub text not null,
  season text[] not null default '{}',
  color text,
  formality text,
  style_tags text[] not null default '{}',
  is_on_sale boolean not null default false,
  sale_price integer,
  discount_ends_at timestamptz,
  discount_fetched_at timestamptz not null,
  status text not null default 'saved',
  must_buy boolean not null default false,
  must_buy_note text,
  must_buy_at timestamptz,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint products_source_check check (source in ('musinsa', '29cm', 'wconcept', 'screenshot', 'other')),
  constraint products_status_check check (status in ('saved', 'purchased', 'dropped')),
  constraint products_formality_check check (formality is null or formality in ('casual', 'smart_casual', 'formal')),
  constraint products_season_check check (season <@ array['spring', 'summer', 'fall', 'winter']::text[]),
  constraint products_category_check check ((category_main, category_sub) in (
    ('상의', '니트'), ('상의', '티셔츠'), ('상의', '셔츠'), ('상의', '맨투맨/후드'),
    ('하의', '데님'), ('하의', '슬랙스'), ('하의', '팬츠'), ('하의', '스커트'),
    ('아우터', '코트'), ('아우터', '자켓'), ('아우터', '패딩'), ('아우터', '가디건'),
    ('원피스', '원피스'),
    ('신발', '구두'), ('신발', '단화'), ('신발', '스니커즈'), ('신발', '부츠'),
    ('가방', '백팩'), ('가방', '숄더/토트'), ('가방', '크로스'),
    ('액세서리', '모자'), ('액세서리', '목도리/장갑'), ('액세서리', '주얼리'), ('액세서리', '벨트'),
    ('기타', '기타')
  )),
  constraint products_original_price_check check (original_price is null or original_price >= 0),
  constraint products_sale_price_check check (sale_price is null or sale_price >= 0),
  constraint products_must_buy_note_check check (must_buy_note is null or char_length(must_buy_note) <= 40),
  -- 스크린샷 상품은 url이 없고, 링크 상품은 url이 있다.
  constraint products_url_check check ((source = 'screenshot') = (url is null)),
  -- 썸네일 경로는 반드시 그 기기 폴더 아래(<device_id>/<uuid>.webp).
  constraint products_image_path_check check (image_path is null or image_path like device_id::text || '/%')
);

-- 같은 기기 안에서 같은 링크는 하나(TR-5 중복·복원 판정)
create unique index products_device_url_key on public.products (device_id, url) where url is not null;
-- 저장함·휴지통 목록
create index products_device_deleted_created_idx on public.products (device_id, deleted_at, created_at desc);
-- 휴지통 지연 정리(TR-4)
create index products_deleted_at_idx on public.products (deleted_at) where deleted_at is not null;

-- updated_at 자동 갱신
create or replace function public.set_updated_at() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger products_set_updated_at
  before update on public.products
  for each row execute function public.set_updated_at();

-- ─────────────────────────────────────────────────────────────
-- triggers: 일정(SCH)
-- ─────────────────────────────────────────────────────────────
create table public.triggers (
  id uuid primary key default gen_random_uuid(),
  device_id uuid not null references public.devices(id) on delete cascade,
  text text not null,
  title text not null,
  event_date date not null,
  notify_on date not null,
  dismissed boolean not null default false,
  created_at timestamptz not null default now(),

  constraint triggers_notify_on_check check (notify_on = event_date - 7)
);

create index triggers_device_event_idx on public.triggers (device_id, event_date);

-- ─────────────────────────────────────────────────────────────
-- alert_dismissals: 확인한 알림(MB-4)
-- ─────────────────────────────────────────────────────────────
create table public.alert_dismissals (
  device_id uuid not null references public.devices(id) on delete cascade,
  alert_key text not null,
  dismissed_at timestamptz not null default now(),
  primary key (device_id, alert_key),

  constraint alert_dismissals_key_check check (char_length(alert_key) between 1 and 200)
);

-- ─────────────────────────────────────────────────────────────
-- analysis_log: 분석 횟수 제한(기기당·전체 하루 KST)
-- ─────────────────────────────────────────────────────────────
create table public.analysis_log (
  id bigint generated always as identity primary key,
  device_id uuid not null references public.devices(id) on delete cascade,
  at timestamptz not null default now(),
  ok boolean not null
);

create index analysis_log_device_at_idx on public.analysis_log (device_id, at);
create index analysis_log_at_idx on public.analysis_log (at);

-- ─────────────────────────────────────────────────────────────
-- RLS: 모두 켜고 정책은 만들지 않는다 → anon·authenticated 차단, 서버(service role)만 접근
-- ─────────────────────────────────────────────────────────────
alter table public.devices enable row level security;
alter table public.products enable row level security;
alter table public.triggers enable row level security;
alter table public.alert_dismissals enable row level security;
alter table public.analysis_log enable row level security;

-- ─────────────────────────────────────────────────────────────
-- Storage: 스크린샷 썸네일(private). 화면은 /api/images/<uuid>.webp로만 받는다.
-- ─────────────────────────────────────────────────────────────
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('thumbnails', 'thumbnails', false, 1048576, array['image/webp'])
on conflict (id) do nothing;
