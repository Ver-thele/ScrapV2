# 이메일 알림 설정 (SPEC §8.13)

할인이 내일 끝나는 상품("할인이 끝나가요")과 담은 지 3일 된 상품("이 상품은 어때요?")을 상품마다 메일 한 통으로 알려요.
아래 1~3을 다 하기 전에는 배포해도 알림이 꺼져 있어요. 사이트의 다른 기능에는 영향이 없어요.

## 1. DB 바꾸기

DB 스키마는 One-way door(SPEC §2)라 **팀원 모두 동의한 뒤에** 돌려요.
Supabase → SQL Editor에 `supabase/migrations/0007_email_alerts.sql` 내용을 붙여넣고 Run.

- `email_sends` 표가 생기고 RLS(자물쇠)가 켜져 있으면 성공이에요.
- `accounts` 표에 `email_alerts_at`, `email_alerts_token` 칸이 생겨요.
- 이걸 하기 전에는 3번을 해도 설정에 알림 카드가 보이지 않고 메일도 나가지 않아요.

## 2. 보내는 메일 서비스 (Brevo)

코드에는 메일 주소가 없어요. 보내는 주소는 환경변수 `MAIL_FROM`에 넣은 값이에요.

1. **발신자 등록:** Brevo → Settings → Senders, Domains, IPs → Senders → **Add a sender**. 이름은 위시핀, 주소는 팀이 받아 볼 수 있는 메일 주소.
   그 주소로 온 6자리 코드를 넣으면 등록돼요. 메일 아래쪽 '보낸 곳'에 이 주소가 보여요.
2. **SMTP 키 만들기:** Brevo → Settings → SMTP & API → SMTP 탭. 여기 보이는 로그인 아이디를 적어 두고, SMTP 키를 새로 만들어요.
   키는 한 번만 보여요. API 키로는 안 돼요.

알아 둘 것:
- 무료 요금제는 하루 300통까지이고, 메일 아래에 "Sent with Brevo" 표시가 붙어요.
- 팀 도메인이 없으면(gmail.com 같은 무료 주소를 등록하면) 받는 사람에게는 보낸 주소가 Brevo 주소로 바뀌어 보여요. 도메인을 사서 Brevo에 인증하면 우리 주소로 보여요.
- Settings → Security → Authorized IPs에서 **SMTP keys의 차단은 끈 채로** 둬요. Vercel은 서버 주소가 계속 바뀌어서 켜면 막혀요.
- SMTP 키는 90일 동안 한 통도 보내지 않으면 꺼져요.
- Brevo는 링크를 자기 주소로 감싸서 클릭을 세요. 눌렀을 때 우리 화면으로 넘어오면 정상이에요.

## 3. Vercel 환경변수

Vercel → 프로젝트 → Settings → Environment Variables(Production)에 넣고 Redeploy를 눌러요. 값은 채팅·커밋·이슈에 붙여넣지 마세요.

| 이름 | 값 |
|---|---|
| `MAIL_FROM` | Brevo에 등록한 발신자 주소 |
| `SMTP_USER` | Brevo SMTP 탭에 보이는 로그인 아이디(발신자 주소와 다를 수 있어요) |
| `SMTP_PASS` | Brevo SMTP 키 |
| `CRON_SECRET` | 직접 만든 16자 이상의 임의 문자열. 터미널에서 `openssl rand -hex 32` |
| `SITE_URL` | 배포 주소. 비우면 Vercel이 주는 주소를 써요 |

다른 메일 서비스를 쓸 때만 `SMTP_HOST`(기본 `smtp-relay.brevo.com`)와 `SMTP_PORT`(기본 `587`)를 넣어요.

예약 실행은 `vercel.json`에 있어서 배포하면 저절로 등록돼요(Vercel → Settings → Cron Jobs에서 확인).
한국 시간 9시대에 하루 한 번 돌아요. 무료 요금제는 9시 정각이 아니라 9시부터 9시 59분 사이예요.

## 4. 시험하기

1. 팀원 계정으로 로그인하고 설정에서 알림을 켠 뒤 상품 두 개를 담아요.
2. Supabase → Table Editor → products에서 하나는 `created_at`을 3일 전으로 바꿔요.
   다른 하나는 `is_on_sale`을 true로, `discount_ends_at`을 내일로 바꿔요.
3. Vercel → Settings → Cron Jobs에서 `/api/cron/email`의 Run을 누르면 바로 보내요.
4. 다시 시험하려면 `email_sends`에서 그 상품의 줄을 지워요.

**Run은 알림을 켠 모든 사람에게 보내요.** 사용자가 생긴 뒤에는 시험용으로 누르지 마세요.

## 5. 잠깐 멈추기

`CRON_SECRET`이나 `SMTP_PASS`를 지우고 Redeploy하면 발송이 멈추고 설정 카드도 사라져요. 사용자가 켜 둔 상태는 남아 있어요.

## 켜기 전에 팀이 정할 것

- 제목 앞에 `(광고)`를 붙일지. 할인 알림은 광고성 정보로 볼 여지가 있어요. 지금 코드는 붙이지 않아요.
  붙이려면 `src/lib/emailTemplate.ts`의 제목만 고치면 돼요.

## 로컬 개발 (STORE=memory)

메일을 보내지 않고 `npm run dev` 터미널에 제목과 본문을 찍어요. `.env.local`에 `CRON_SECRET`을 넣고 이렇게 불러요.

```bash
curl -H "Authorization: Bearer <CRON_SECRET 값>" http://localhost:3000/api/cron/email
```
