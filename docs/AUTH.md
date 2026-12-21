# 이메일 계정 설정 (SPEC §4.1)

로그인은 선택이에요. 시작 화면에서 [게스트로 로그인]을 고르면 지금처럼 기기 코드로 써요.
환경변수는 새로 넣을 것이 없어요(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY를 그대로 써요).
가입 확인 메일은 쓰지 않아요: 가입하면 바로 로그인돼요.

## 1. DB 바꾸기 (꼭 필요)

Supabase → SQL Editor에 `supabase/migrations/0005_accounts.sql` 내용을 붙여넣고 Run.

- Table Editor에 `accounts` 표가 생기고 RLS(자물쇠)가 켜져 있으면 성공이에요.
- `devices` 표에 `merged_into` 칸이 생겨요.
- 이걸 하기 전에 배포하면 가입·로그인에서 오류가 나요.

## 2. Supabase Auth 설정

Authentication → Sign In / Providers → **Email**이 켜져 있으면 돼요(새 프로젝트는 기본으로 켜져 있어요).
**Confirm email**은 켜져 있어도 꺼져 있어도 상관없어요. 서버가 이메일 확인이 끝난 계정을 바로 만들어서 확인 메일을 보내지 않아요.

## 3. 비밀번호 찾기 (쓰려면)

비밀번호 찾기만 메일을 써요. 쓰지 않을 거면 이 단계는 건너뛰어도 돼요(가입·로그인은 메일 없이 돼요).

1. **SMTP 연결:** Supabase 기본 메일은 프로젝트 팀원에게만, 시간당 2통만 보내요. 실제 사용자에게 보내려면
   Authentication → Emails → SMTP Settings에서 메일 서비스(예: Gmail 앱 비밀번호, Brevo)를 연결해요.
   새 무료 프로젝트는 SMTP를 연결해야 메일 템플릿도 바꿀 수 있어요.
2. **Site URL:** Authentication → URL Configuration → Site URL을 배포 주소로(예: `https://scrap-v2-seven.vercel.app`, 끝에 `/` 없이).
3. **템플릿:** Authentication → Emails → Templates → **Reset Password**의 링크를 우리 주소로 바꿔요.

```html
<h2>비밀번호를 바꿔 주세요</h2>
<p>아래 링크에서 새 비밀번호를 정할 수 있어요.</p>
<p><a href="{{ .SiteURL }}/reset-password#token_hash={{ .TokenHash }}">새 비밀번호 정하기</a></p>
<p>요청한 적이 없다면 이 메일은 무시해 주세요.</p>
```

링크의 `#`(해시)은 그대로 두세요. 해시는 서버로 가지 않아서 토큰이 서버 로그에 남지 않아요.

SMTP 없이 운영하다 누가 비밀번호를 잊으면: Supabase → Authentication → Users에서 그 사용자를 골라 비밀번호를 직접 바꿔 줄 수 있어요.

## 4. 동작 방식 요약

- 시작 화면(/): 이메일·비밀번호 → [로그인], 그 아래 [게스트로 로그인]. 로그인했거나 게스트를 고른 브라우저는 다음부터 바로 저장함으로 가요.
- 계정 하나 = 저장함(기기) 하나. 로그인하면 이 브라우저의 sid 쿠키가 계정 저장함의 코드로 바뀌어요.
- 계정에 묶이지 않은 이 브라우저의 상품·일정은 로그인할 때 계정 저장함으로 합쳐져요. 같은 링크는 하나만 남아요.
- 합쳐진 옛 코드로 설정한 아이폰 단축어는 그대로 계정 저장함에 담아요.
- 로그아웃하면 이 브라우저는 빈 새 저장함을 써요. 계정 저장함은 그대로예요.
- 안드로이드 앱은 /saved로 바로 열려서 시작 화면이 없고, 설정 → 계정 카드에서 로그인해요.

## 로컬 개발 (STORE=memory)

가입·로그인은 메모리에서 바로 돼요. 비밀번호 재설정 메일 대신 `npm run dev` 터미널에 링크 경로를 찍어요.
예: `[auth:memory] 비밀번호 재설정 링크: /reset-password#token_hash=…`
