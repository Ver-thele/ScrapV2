# 위시핀 (Wishpin)

온라인 쇼핑몰에서 찜한 상품(패션·뷰티·식품·디지털·리빙·취미 등)을 링크·스크린샷·휴대폰 공유하기로 한곳에 모아 AI가 자동 분류하고, 일정에 맞춰 살 것을 골라 주는 웹앱과 안드로이드 앱입니다. 화면에 보이는 서비스 이름은 **위시핀**(영문 Wishpin)입니다. 저장소·패키지 이름은 처음 이름(스크랩 v2)을 그대로 씁니다.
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
| `SMTP_USER` / `SMTP_PASS` / `MAIL_FROM` / `CRON_SECRET` | | 이메일 알림(docs/EMAIL.md). 하나라도 없으면 알림만 꺼짐 |
| `SITE_URL` | | 메일 링크에 쓰는 배포 주소. 비우면 Vercel이 주는 주소 |

키는 `.env.local`과 Vercel 환경변수에만 둡니다. 채팅·커밋·스크린샷에 넣지 마세요.

## 3. Supabase 연결

1. https://supabase.com → New project. Region은 **Northeast Asia (Seoul)**.
2. 왼쪽 **SQL Editor** → New query → `supabase/migrations/0001_init.sql` 내용을 통째로 붙여넣고 **Run**. 이어서 `0002_grants.sql`, `0003_mvp.sql`(쇼핑 전반 분류표 + 일정 해석 칸), `0004_taxonomy_sources.sql`(분류표 확장 + 쿠팡·네이버 출처)도 차례로 실행합니다.
3. **Table Editor**에 `devices`, `products`, `triggers`, `alert_dismissals`, `analysis_log`가 생겼는지, **Storage**에 `thumbnails`(Public 아님)가 생겼는지 확인합니다.
4. **Project Settings → API**(또는 API Keys)에서 Project URL과 service_role(secret) 키를 복사해 `.env.local`에 넣고 `STORE=supabase`로 바꾸면 로컬에서도 Supabase를 씁니다.

모든 테이블은 RLS가 켜져 있고 정책이 없습니다. 브라우저(anon 키)에서는 아무것도 읽을 수 없고, 서버만 service_role 키로 접근합니다. 스키마를 바꿀 때는 새 파일(`0004_….sql`)을 만듭니다(SPEC §2 One-way door).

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

## 6. 팀 협업 가이드

팀원 3명(GitHub 개인 계정)이 한 저장소에서 작업해요.

### 처음 시작하기
1. 저장소 소유자가 GitHub 저장소 → Settings → Collaborators → Add people에서 팀원을 초대해요(Write 권한). 팀원은 메일이나 알림의 초대를 수락해요.
2. 받아서 실행해요.
   ```bash
   git clone https://github.com/Ver-thele/ScrapV2.git
   cd ScrapV2
   npm install
   copy .env.example .env.local     # macOS/Linux: cp
   npm run dev
   ```
   `.env.example` 그대로면 `STORE=memory`와 mock 분석기로 돌아가요. 키 없이 바로 개발할 수 있어요.
3. 작업 규칙은 [CLAUDE.md](CLAUDE.md)에 있어요. AI 도구로 작업한다면 `CLAUDE.md`와 `AGENTS.md`를 읽게 하세요.

### 브랜치와 PR
- `main`에 직접 push하지 않아요. 브랜치를 만들어 작업하고 PR을 올려요. 브랜치 이름은 `feat/…`, `fix/…`, `docs/…`처럼 짓고, 한 PR은 한 가지 일만 담아요.
- PR을 올리기 전에 아래 세 가지를 통과시켜요.
  ```bash
  npm test
  npm run typecheck
  npm run build
  ```
- 다른 팀원 1명이 확인한 뒤에 합쳐요. 합치면 `main`에서 Vercel이 자동 배포해요.
- 소유자는 GitHub → Settings → Branches → Add branch ruleset에서 `main`에 "Require a pull request before merging"(승인 1명)을 켜 두면 좋아요.
- 작업을 시작하기 전에 `git pull`로 최신 `main`을 받아요. 같은 파일을 둘이 고치면 충돌이 나니 맡은 영역을 미리 나눠요.

### 코드 규칙(요약)
- DB·Storage 접근은 `src/server/repo/*`에서만 해요. 라우트나 컴포넌트에서 Supabase를 직접 부르지 않아요.
- 날짜는 `src/lib/kst.ts`만 써요. 색·폰트·모양은 `src/styles/tokens.css` 변수만 써요.
- 타입은 `src/domain/*`의 zod 스키마에서 가져와요. UI 문구는 한국어 해요체예요.
- 테스트를 먼저 쓰고, 테스트 이름에 요구사항 ID를 넣어요(예: `TR-4 30일 지난 상품은 영구 삭제`).
- 동작이 [docs/SPEC.md](docs/SPEC.md)와 달라져야 하면 먼저 팀에 알리고, 합의되면 SPEC도 같이 고쳐요.

### 먼저 합의해야 하는 것(One-way door)
아래는 한 번 배포되면 되돌리기 어려워서, 고치기 전에 팀원 모두의 동의를 받아요(SPEC §2).
- DB 스키마(`supabase/migrations/`). 기존 파일은 고치지 말고 `0004_….sql`처럼 새 파일을 만들어요.
- 기기 코드 방식과 쿠키 이름
- `/api/ingest` 요청·응답 형식(배포된 단축어가 의존해요)
- 공유 대상 경로 `/share`
- 카테고리 분류표, 휴지통 보관 기간

### 비밀값
- 키는 `.env.local`과 Vercel 환경변수에만 둬요. 커밋·PR·이슈·채팅·스크린샷에 넣지 않아요. `.env*`는 `.gitignore`에 있어요(`.env.example` 제외).
- `SUPABASE_SERVICE_ROLE_KEY`, `ANTHROPIC_API_KEY`는 서버 코드에서만 써요.
- 개발은 `STORE=memory`나 개인용 테스트 Supabase 프로젝트로 해요. 운영 `service_role` 키는 팀원에게 나눠 주지 않아요. 운영 DB를 직접 봐야 하면 Supabase와 Vercel 프로젝트에 멤버로 초대해요.
- 키가 노출됐다면 바로 폐기하고 새로 발급해요.

### 슬라이스가 끝났을 때
[docs/CHECKLIST.md](docs/CHECKLIST.md)에 그 슬라이스의 손 확인 항목을 더하고, 배포된 주소에서 휴대폰으로 직접 확인해요.
