# 스크랩 v2

온라인 의류 쇼핑몰에서 찜한 상품을 링크·스크린샷·휴대폰 공유하기로 한곳에 모아 자동 분류하고, 살지 말지 정하게 돕는 웹앱입니다.
명세의 정본은 [docs/SPEC.md](docs/SPEC.md), 에이전트 규칙은 [CLAUDE.md](CLAUDE.md), 손 확인 항목은 [docs/CHECKLIST.md](docs/CHECKLIST.md)입니다.

기술: Next.js 16 (App Router, TypeScript strict) · zod · Supabase(Postgres + Storage) · Vercel · vitest

## 1. 로컬에서 실행

준비물: Node.js 22 이상(24 권장).

```bash
npm install
cp .env.example .env.local     # Windows PowerShell: copy .env.example .env.local
npm run dev                    # http://localhost:3000
```

`.env.example` 그대로면 `STORE=memory`(Supabase 없이, 서버를 끄면 데이터가 사라짐)와 mock 분석기(데모 모드)로 돕니다. 키는 필요 없습니다.

| 명령 | 설명 |
|---|---|
| `npm run dev` | 개발 서버 |
| `npm test` | 테스트(TZ=UTC로 고정) |
| `npm run typecheck` | 타입 검사 |
| `npm run build` | 배포용 빌드 |

## 2. 환경변수

| 이름 | 필수 | 설명 |
|---|---|---|
| `STORE` | | `supabase`(기본) 또는 `memory` |
| `SUPABASE_URL` | STORE=supabase면 필수 | Supabase Project URL |
| `SUPABASE_SERVICE_ROLE_KEY` | STORE=supabase면 필수 | service_role(또는 secret) 키. **서버에서만** 씀 |
| `ANTHROPIC_API_KEY` | | 없으면 데모 모드(mock 분석기) |
| `EXTRACTOR` | | `mock`이면 키가 있어도 데모 모드 |
| `LIMIT_PER_DEVICE` / `LIMIT_GLOBAL` | | 하루(KST) 분석 횟수. 기본 40 / 400 |
| `NEXT_PUBLIC_IOS_SHORTCUT_URL` | | 아이폰 단축어 iCloud 링크(S4) |

키는 `.env.local`과 Vercel 환경변수에만 둡니다. 채팅·커밋·스크린샷에 넣지 마세요.

## 3. Supabase 연결

1. https://supabase.com → New project. Region은 **Northeast Asia (Seoul)**.
2. 왼쪽 **SQL Editor** → New query → `supabase/migrations/0001_init.sql` 내용을 통째로 붙여넣고 **Run**.
3. **Table Editor**에 `devices`, `products`, `triggers`, `alert_dismissals`, `analysis_log`가 생겼는지, **Storage**에 `thumbnails`(Public 아님)가 생겼는지 확인합니다.
4. **Project Settings → API**(또는 API Keys)에서 Project URL과 service_role(secret) 키를 복사해 `.env.local`에 넣고 `STORE=supabase`로 바꾸면 로컬에서도 Supabase를 씁니다.

모든 테이블은 RLS가 켜져 있고 정책이 없습니다. 브라우저(anon 키)에서는 아무것도 읽을 수 없고, 서버만 service_role 키로 접근합니다. 스키마를 바꿀 때는 새 파일(`0002_….sql`)을 만듭니다(SPEC §2 One-way door).

## 4. Vercel 배포

1. GitHub에 비공개 저장소를 만들고 이 폴더를 push합니다.
2. https://vercel.com → Add New → Project → 저장소 Import. Framework는 Next.js로 자동 인식됩니다.
3. **Environment Variables**에 넣습니다(Production·Preview 둘 다):
   - `STORE` = `supabase`
   - `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`
   - `EXTRACTOR` = `mock` (분석기를 붙이는 S1 전까지)
4. **Deploy**. 끝나면 나온 주소를 휴대폰으로 열고 [docs/CHECKLIST.md](docs/CHECKLIST.md)의 S0 항목을 확인합니다.
5. 이후에는 `main`에 push할 때마다 자동 배포됩니다. 환경변수를 바꾸면 Deployments → Redeploy를 눌러야 반영됩니다.

## 5. 폴더

| 경로 | 내용 |
|---|---|
| `src/app/` | 화면과 API 라우트 |
| `src/proxy.ts` | 기기 코드(sid 쿠키) 발급 |
| `src/domain/` | zod 스키마(타입의 정본) |
| `src/lib/kst.ts` | 날짜는 이것만 씀(Asia/Seoul) |
| `src/lib/env.ts` | 환경변수 검증 |
| `src/server/repo/` | DB·Storage 접근(메모리 / Supabase 구현) |
| `src/styles/tokens.css` | 색·폰트·모양 토큰 |
| `supabase/migrations/` | DB 스키마 |
| `tests/` | vitest |
