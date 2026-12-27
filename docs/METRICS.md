# 사용 지표 집계 (SPEC §8.12 LOG)

Supabase 대시보드 → SQL Editor에서 돌린다. 날짜는 KST로 자른다(SPEC §3).
- 접속(LOG-1)은 Vercel 대시보드 → 프로젝트 → Analytics에서 본다. 처음 한 번 Analytics를 켜야 모인다.
- 사용자 수는 `coalesce(d.merged_into, e.device_id)`로 센다. 계정으로 합친 기기는 한 사람이다(LOG-9).
- `props->>'backfill' = 'true'`는 0006 마이그레이션이 기존 데이터로 채운 줄이다. 출시 전 숫자는 영구 삭제된 상품만큼 적다.

## 이벤트

| 이름 | 뜻 | props |
|---|---|---|
| guest_started | 계정 없는 기기의 첫 상품 저장(기기마다 한 번) | |
| signed_up | 가입(계정 저장함 기기마다 한 번) | |
| product_saved | 새로 저장, 휴지통에서 되살림 | channel(web·app·share·ios), kind(link·screenshot), restored, productId |
| shop_opened | 판매 페이지 열기 | from(photo·info·menu·alerts·cards), productId |
| card_action | 상품 카드·정리 카드 버튼 누르기 | action, view(saved·cards), productId |
| email_sent | 알림 메일 발송(메일 한 통 = 상품 하나) | productId, kind(sale_ending·saved_reminder) |
| email_clicked | 메일의 [살지 정하기] 누르기 | productId, kind |
| email_unsubscribed | 이메일 알림 끄기 | from(mail·settings) |

## 북극성 지표: 다시 꺼낸 상품 수(LOG-13)

저장한 다음 날(KST) 이후에 판매 페이지를 열었거나 샀어요·포기했어요·무조건 살 것(켜기)을 누른 상품 수. 같은 상품은 한 번만 센다.
- 상품 번호가 남기 시작한 M16 배포 뒤의 기록만 센다. 그 전 클릭은 어느 상품인지 알 수 없다.
- M16 전에 저장했다가 영구 삭제한 상품은 저장한 날을 알 수 없어 빠진다.
- 누른 순간을 센다. 나중에 되돌려도 줄지 않는다.

누적:

```sql
with saved as (
  -- 처음 저장한 날. 영구 삭제된 상품은 product_saved 기록으로 안다
  select person, product_id, (min(at) at time zone 'Asia/Seoul')::date as saved_on
  from (
    select coalesce(d.merged_into, p.device_id) as person, p.id::text as product_id, p.created_at as at
    from products p join devices d on d.id = p.device_id
    union all
    select coalesce(d.merged_into, e.device_id), e.props->>'productId', e.occurred_at
    from events e join devices d on d.id = e.device_id
    where e.name = 'product_saved' and e.props ? 'productId'
  ) s
  group by person, product_id
),
revisit as (
  select s.person, s.product_id, (e.occurred_at at time zone 'Asia/Seoul')::date as day
  from events e
  join devices d on d.id = e.device_id
  join saved s on s.person = coalesce(d.merged_into, e.device_id) and s.product_id = e.props->>'productId'
  where (e.name = 'shop_opened'
         or (e.name = 'card_action' and e.props->>'action' in ('purchased', 'dropped', 'must_buy_on')))
    and (e.occurred_at at time zone 'Asia/Seoul')::date > s.saved_on
)
select count(distinct product_id) as 다시_꺼낸_상품,
       count(distinct person)     as 다시_꺼낸_사용자
from revisit;
```

주별(월요일 시작). 같은 상품도 다른 주에 다시 꺼내면 그 주에 또 센다:

```sql
with saved as (
  -- 처음 저장한 날. 영구 삭제된 상품은 product_saved 기록으로 안다
  select person, product_id, (min(at) at time zone 'Asia/Seoul')::date as saved_on
  from (
    select coalesce(d.merged_into, p.device_id) as person, p.id::text as product_id, p.created_at as at
    from products p join devices d on d.id = p.device_id
    union all
    select coalesce(d.merged_into, e.device_id), e.props->>'productId', e.occurred_at
    from events e join devices d on d.id = e.device_id
    where e.name = 'product_saved' and e.props ? 'productId'
  ) s
  group by person, product_id
),
revisit as (
  select s.person, s.product_id, (e.occurred_at at time zone 'Asia/Seoul')::date as day
  from events e
  join devices d on d.id = e.device_id
  join saved s on s.person = coalesce(d.merged_into, e.device_id) and s.product_id = e.props->>'productId'
  where (e.name = 'shop_opened'
         or (e.name = 'card_action' and e.props->>'action' in ('purchased', 'dropped', 'must_buy_on')))
    and (e.occurred_at at time zone 'Asia/Seoul')::date > s.saved_on
)
select date_trunc('week', day)::date as 주,
       count(distinct product_id)    as 다시_꺼낸_상품,
       count(distinct person)        as 다시_꺼낸_사용자
from revisit
group by 1
order by 1 desc;
```

## KPI: 3일 후 다시 꺼낸 사용자 비율(LOG-14)

그 주에 상품을 저장한 사용자 가운데, 그 상품을 저장 3~9일 뒤에 다시 꺼낸(LOG-13과 같은 기준) 사용자 비율. 여러 번 눌러도 한 명이다.
- 3~9일은 딱 7일이라 저장한 요일과 상관없이 모든 요일이 한 번씩 들어간다.
- `확정`이 false인 주는 아직 다시 꺼낼 시간이 남아 있어 비율이 더 오를 수 있다. 주끼리 비교할 때는 true인 주만 본다.
- 상품 번호가 남기 시작한 날(M16 배포)부터 저장한 상품만 센다. 첫 주는 배포한 날부터라 사용자가 적다.
- 여러 주에 저장한 사용자는 주마다 센다. 주별 사용자 수를 더해도 전체 사용자 수가 아니다.

```sql
with saved as (
  -- 처음 저장한 날. 영구 삭제된 상품은 product_saved 기록으로 안다
  select person, product_id, (min(at) at time zone 'Asia/Seoul')::date as saved_on
  from (
    select coalesce(d.merged_into, p.device_id) as person, p.id::text as product_id, p.created_at as at
    from products p join devices d on d.id = p.device_id
    union all
    select coalesce(d.merged_into, e.device_id), e.props->>'productId', e.occurred_at
    from events e join devices d on d.id = e.device_id
    where e.name = 'product_saved' and e.props ? 'productId'
  ) s
  group by person, product_id
),
start as (
  -- 상품 번호가 남기 시작한 날
  select (min(occurred_at) at time zone 'Asia/Seoul')::date as day
  from events
  where name = 'product_saved' and props ? 'productId'
),
revisit as (
  select distinct s.person, s.product_id
  from events e
  join devices d on d.id = e.device_id
  join saved s on s.person = coalesce(d.merged_into, e.device_id) and s.product_id = e.props->>'productId'
  where (e.name = 'shop_opened'
         or (e.name = 'card_action' and e.props->>'action' in ('purchased', 'dropped', 'must_buy_on')))
    and (e.occurred_at at time zone 'Asia/Seoul')::date - s.saved_on between 3 and 9
)
select date_trunc('week', s.saved_on)::date                                    as 저장한_주,
       count(distinct s.person)                                                as 저장한_사용자,
       count(distinct r.person)                                                as 다시_꺼낸_사용자,
       round(100.0 * count(distinct r.person) / count(distinct s.person), 1)   as 비율,
       (now() at time zone 'Asia/Seoul')::date > date_trunc('week', s.saved_on)::date + 15 as 확정
from saved s
join start on s.saved_on >= start.day
left join revisit r on r.person = s.person and r.product_id = s.product_id
group by date_trunc('week', s.saved_on)
order by 1 desc;
```

## 한눈에(누적)

```sql
select e.name,
       count(*)                                         as 횟수,
       count(distinct coalesce(d.merged_into, e.device_id)) as 사용자
from events e
join devices d on d.id = e.device_id
group by e.name
order by e.name;
```

## 일별 저장 횟수·저장한 사용자 수

```sql
select (e.occurred_at at time zone 'Asia/Seoul')::date      as 날짜,
       count(*)                                          as 저장,
       count(distinct coalesce(d.merged_into, e.device_id)) as 저장한_사용자
from events e
join devices d on d.id = e.device_id
where e.name = 'product_saved'
group by 1
order by 1 desc;
```

## 담은 경로별 저장

```sql
select coalesce(props->>'channel', '기존 데이터') as 경로, count(*) as 저장
from events
where name = 'product_saved'
group by 1
order by 2 desc;
```

## 일별 게스트 시작·가입

```sql
select (occurred_at at time zone 'Asia/Seoul')::date as 날짜,
       count(*) filter (where name = 'guest_started') as 게스트_시작,
       count(*) filter (where name = 'signed_up')     as 가입
from events
where name in ('guest_started', 'signed_up')
group by 1
order by 1 desc;
```

## 판매 페이지 이동(어디서 눌렀나)

```sql
select props->>'from' as 위치, count(*) as 횟수,
       count(distinct coalesce(d.merged_into, e.device_id)) as 사용자
from events e
join devices d on d.id = e.device_id
where e.name = 'shop_opened'
group by 1
order by 2 desc;
```

## 카드 버튼별

```sql
select props->>'action' as 버튼, count(*) as 횟수
from events
where name = 'card_action'
group by 1
order by 2 desc;
```

## 저장한 사람 중 판매 페이지까지 간 비율

```sql
with u as (
  select coalesce(d.merged_into, e.device_id) as person, e.name
  from events e join devices d on d.id = e.device_id
)
select count(distinct person) filter (where name = 'product_saved') as 저장한_사람,
       count(distinct person) filter (where name = 'shop_opened')   as 판매페이지_간_사람
from u;
```

## 이메일 알림: 종류별 발송·클릭률·7일 안에 결정한 비율

클릭은 상품·종류마다 한 번으로 센다. 결정 = 메일을 받은 상품이 지금 샀어요나 포기했어요 상태이고, 마지막으로 바뀐 때가 발송 뒤 7일 안(되돌리거나 나중에 고치면 달라져서 어림값이다).

```sql
with s as (
  select e.props->>'productId' as pid, e.props->>'kind' as kind, min(e.occurred_at) as at
  from events e where e.name = 'email_sent' group by 1, 2
),
c as (
  select distinct props->>'productId' as pid, props->>'kind' as kind from events where name = 'email_clicked'
)
select s.kind                                                             as 종류,
       count(*)                                                           as 발송,
       count(c.pid)                                                       as 클릭한_메일,
       round(100.0 * count(c.pid) / count(*), 1)                          as 클릭률,
       count(*) filter (where p.status <> 'saved'
                          and p.updated_at between s.at and s.at + interval '7 days') as 결정
from s
left join c on c.pid = s.pid and c.kind = s.kind
left join products p on p.id::text = s.pid
group by 1
order by 1;
```

## 이메일 알림: 메일을 받고 7일 안에 다시 꺼낸 상품

메일을 받은 상품 가운데 발송 뒤 7일 안에 다시 꺼낸(LOG-13과 같은 기준) 상품 수와 비율. 메일의 [살지 정하기]를 누르지 않고 직접 들어와 다시 꺼낸 것도 센다.
- 메일을 받지 않았어도 꺼냈을 상품이 섞여 있다. 메일 덕분이라고 단정하지 않는다.
- 보낸 지 7일이 안 된 메일은 아직 다시 꺼낼 시간이 남아 있어 최근 비율은 낮게 나온다.
- 한 상품이 두 종류를 모두 받았으면 종류마다 센다.

```sql
with saved as (
  -- 처음 저장한 날. 영구 삭제된 상품은 product_saved 기록으로 안다
  select person, product_id, (min(at) at time zone 'Asia/Seoul')::date as saved_on
  from (
    select coalesce(d.merged_into, p.device_id) as person, p.id::text as product_id, p.created_at as at
    from products p join devices d on d.id = p.device_id
    union all
    select coalesce(d.merged_into, e.device_id), e.props->>'productId', e.occurred_at
    from events e join devices d on d.id = e.device_id
    where e.name = 'product_saved' and e.props ? 'productId'
  ) s
  group by person, product_id
),
mail as (
  select coalesce(d.merged_into, e.device_id) as person, e.props->>'productId' as product_id,
         e.props->>'kind' as kind, min(e.occurred_at) as sent_at
  from events e join devices d on d.id = e.device_id
  where e.name = 'email_sent'
  group by 1, 2, 3
),
result as (
  select m.kind, exists (
    select 1
    from events e
    join devices d on d.id = e.device_id
    join saved s on s.person = m.person and s.product_id = m.product_id
    where coalesce(d.merged_into, e.device_id) = m.person
      and e.props->>'productId' = m.product_id
      and (e.name = 'shop_opened'
           or (e.name = 'card_action' and e.props->>'action' in ('purchased', 'dropped', 'must_buy_on')))
      and e.occurred_at > m.sent_at and e.occurred_at <= m.sent_at + interval '7 days'
      and (e.occurred_at at time zone 'Asia/Seoul')::date > s.saved_on
  ) as revisited
  from mail m
)
select kind                                                               as 종류,
       count(*)                                                           as 메일_받은_상품,
       count(*) filter (where revisited)                                  as 다시_꺼낸_상품,
       round(100.0 * count(*) filter (where revisited) / count(*), 1)     as 비율
from result
group by 1
order by 1;
```

## 이메일 알림을 켠 계정·끈 횟수

```sql
select (select count(*) from accounts where email_alerts_at is not null)                          as 켠_계정,
       (select count(*) from accounts)                                                            as 전체_계정,
       count(*) filter (where props->>'from' = 'mail')                                            as 메일에서_끔,
       count(*) filter (where props->>'from' = 'settings')                                        as 설정에서_끔
from events
where name = 'email_unsubscribed';
```
