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
| product_saved | 새로 저장, 휴지통에서 되살림 | channel(web·app·share·ios), kind(link·screenshot), restored |
| shop_opened | 카드에서 판매 페이지 열기 | from(photo·info·menu) |
| card_action | 카드 버튼 누르기 | action |
| email_sent | 알림 메일 발송(메일 한 통 = 상품 하나) | productId, kind(sale_ending·saved_reminder) |
| email_clicked | 메일의 [살지 정하기] 누르기 | productId, kind |
| email_unsubscribed | 이메일 알림 끄기 | from(mail·settings) |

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

## 이메일 알림을 켠 계정·끈 횟수

```sql
select (select count(*) from accounts where email_alerts_at is not null)                          as 켠_계정,
       (select count(*) from accounts)                                                            as 전체_계정,
       count(*) filter (where props->>'from' = 'mail')                                            as 메일에서_끔,
       count(*) filter (where props->>'from' = 'settings')                                        as 설정에서_끔
from events
where name = 'email_unsubscribed';
```
