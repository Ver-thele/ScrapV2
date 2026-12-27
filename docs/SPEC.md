# 스크랩 v2 SPEC (서비스명 위시핀 / Wishpin)
버전 2.3 · 2026-12-21 · MVP 배포판 + §4.1 이메일 계정(선택) + M7 쿨톤 리디자인 + M8 분류표 확장·쿠팡/네이버 출처 (버전 1 · 2026-12-04 Sketch 테스트 배포판에서 개정)

## 0. 목적과 범위
- 한 줄: 온라인 쇼핑몰에서 찜한 상품(패션·뷰티·식품·디지털·리빙·취미 등 쇼핑 전반)을 링크·스크린샷·휴대폰 공유하기로 한곳에 모아 AI가 자동 분류하고, "무조건 살 것"·일정·할인 임박을 계기로 살지 말지 정하게 돕는 웹앱(+ 안드로이드 하이브리드 앱). 데스크탑과 모바일 환경 모두를 전제한다.
- 표시 이름: "위시핀"(웹 제목·PWA·앱 이름·워드마크), 영문 "Wishpin"(M14, §10.1 BRAND). 패키지명·applicationId·저장소 이름은 그대로 둔다.
- 사용자: MVP 테스트 사용자. 배포 링크·APK 하나로, 로그인 없이(게스트) 쓴다. 원하면 이메일로 로그인해 여러 기기에서 같은 저장함을 쓴다(§4.1, 선택).
- 이번 범위(MVP, §12 M1~M6): 쇼핑 전반 분류표, '뭐 사지?'(Haiku 일정 해석), 설정 정리(기기 코드 카드·이어 쓰기 삭제), 첫 실행 온보딩, 리디자인(다크 모드 포함, M7에서 '쿨톤 쇼핑앱'으로 다시 바꿈). Sketch판 범위(이전 스케치 기능 + 무조건 살 것 + 휴지통 + 배포 + 아이폰 단축어 + 앱 안 알림)는 그대로 유지.
- 범위 밖: §13.

## 1. 용어
- 상태(status): saved = 결정 대기 / purchased = 샀어요 / dropped = 포기했어요
- 무조건 살 것(mustBuy): 사용자가 꼭 사겠다고 표시한 상품. 알림·정렬에서 먼저.
- 휴지통: 삭제한 상품이 30일 동안 머무는 곳. 복원할 수 있다.
- 정리 카드: 할인이 곧 끝나는 결정 대기 상품을 한 장씩 스와이프로 정하는 화면.
- 일정('뭐 사지?'): "다음주 수요일 결혼식"처럼 적은 일정을 AI(Haiku)가 날짜·필요한 상품 종류로 읽고, 7일 전부터 어울리는 저장 상품을 추천한다.
- 기기 코드: 기기별 익명 ID. 로그인하지 않아도 이것으로 저장함을 구분한다.
- 계정: 이메일·비밀번호로 만드는 선택 계정. 계정 하나 = 저장함(기기) 하나(§4.1).

## 2. 원칙
- Vertical slice: 슬라이스마다 기능 + 데이터 + 화면 + 배포까지 완주한다.
- Mock first: ANTHROPIC_API_KEY가 없거나 EXTRACTOR=mock이면 mock 분석기. 화면에 "데모 모드"를 표시한다.
- 개인정보는 최소로 받는다: 이름·전화번호는 받지 않는다. 이메일은 사용자가 계정을 만들 때만 받고(§4.1), Supabase Auth만 보관한다. 우리 테이블·로그에는 이메일·비밀번호를 남기지 않는다.
- One-way door(바꾸기 전에 사람에게 묻는다): DB 스키마, 기기 코드 방식과 쿠키 이름, 계정 ↔ 저장함 연결 방식(§4.1), /api/ingest 요청·응답 형식(배포된 단축어가 의존), 공유 대상 경로 /share, 카테고리 분류표, 휴지통 보관 기간, 안드로이드 applicationId(app.pulsescrap.android)와 서명 키, 설치된 앱이 의존하는 API 형식(POST /api/products의 page·code)과 브리지 규약(하위 호환만 허용, §14).
- Two-way door(상수로 빼 두고 자유롭게 바꾼다): 문구, 색, 정렬, 임계값(일수·시간·횟수).

## 3. 날짜·시간
- 기준 시간대는 Asia/Seoul. 서버(Vercel)는 UTC이므로 서버 로컬 시간대에 기대지 않는다.
- src/lib/kst.ts: todayKst() "YYYY-MM-DD", endOfDayKst(ymd) → 그날 23:59:59 KST의 ISO, addDaysKst, daysBetweenKst, formatKst(ymd) → "12월 9일 (수)", weekdayKst, seasonOfKst(ymd)(12~2월 겨울, 3~5월 봄, 6~8월 여름, 9~11월 가을).
- DB: 시각은 timestamptz(UTC), 달력 날짜는 date(KST 기준). 둘을 섞지 않는다.
- 테스트는 TZ=UTC에서 돈다. KST 자정 경계(UTC 14:59 ↔ 15:00)에서 "오늘"이 바뀌는 테스트를 둔다.

## 4. 기기 코드 (익명 ID)
- 쿠키가 없는 요청에 프록시(미들웨어)가 sid 쿠키를 발급한다: crypto.randomUUID(), HttpOnly, Secure, SameSite=Lax, Path=/, Max-Age 400일.
- 서버는 sid로 devices 행을 찾고 없으면 만든다. last_seen_at은 하루 한 번 갱신하면 충분하다.
- 아이폰 단축어는 쿠키가 없으므로 헤더 x-scrap-code에 기기 코드를 담아 /api/ingest만 호출한다. 쿼리스트링에는 코드를 넣지 않는다(로그에 남는다).
- (MVP에서 삭제) 다른 기기에서 이어 쓰기와 /link, POST /api/link는 없앴다. 기기 코드는 아이폰 단축어 카드의 [코드 복사]로만 꺼낸다.
- 기기 코드는 비밀번호처럼 다룬다: 로그·에러·외부 분석 도구에 남기지 않고(우리 DB의 events.device_id는 products처럼 내부 외래키로만 쓴다, §8.12), 화면에는 보여 주지 않는다(설정의 단축어 카드에서 복사만 한다).
- 알려진 한계: 아이폰은 사파리와 "홈 화면에 추가"한 웹앱의 저장소가 분리될 수 있다. MVP에서는 따로 해결하지 않는다(단축어는 코드로 보내므로 영향 없음).

## 4.1 이메일 계정 (선택, 2026-12-21 승인)
- 구조: 비밀번호·메일 발송은 Supabase Auth. 우리는 accounts(user_id ↔ device_id)만 둔다. 계정 하나 = 저장함(기기) 하나. 로그인 상태 = 이 브라우저의 sid가 계정 저장함인지. 별도 세션 쿠키는 쓰지 않는다(§4의 sid 방식 그대로).
- 가입 확인 메일은 쓰지 않는다. 메일은 비밀번호 재설정(ACC-6)에만 쓰고, 링크는 해시(#token_hash=…)로 받아 서버 로그에 남지 않게 한다. 설정은 docs/AUTH.md.
- ACC-0 시작 화면(/): 이메일 칸("이메일을 입력하세요"), 비밀번호 칸("8자리 이상 입력하세요"), 그 아래 포인트 색 [로그인], 그 아래 옅은 회색 [게스트로 로그인], 맨 아래 회원가입·비밀번호 찾기 링크. 시작 화면에서는 내비를 숨긴다. [게스트로 로그인]은 쿠키 scrap_entry=guest를 남기고 저장함으로 간다(기기 코드로 그대로 쓴다). 로그인했거나 게스트를 고른 브라우저는 /에서 바로 /saved로 간다. /login은 시작 화면과 같다(설정에서 온다).
- ACC-1 회원가입(/signup): 이메일 + 비밀번호(8~72자, 두 번 입력) → 확인 메일 없이 계정을 만들고 바로 로그인(ACC-3과 같은 규칙). 이미 가입한 이메일이면 "이미 가입한 이메일이에요. 로그인해 주세요."
- ACC-3 로그인: 맞으면 sid 쿠키를 계정 저장함으로 바꾼다. 계정에 저장함이 아직 없으면 이 브라우저의 저장함을 계정 저장함으로 삼는다(다른 계정 것이거나 이미 합쳐진 기기면 빈 저장함을 새로 만든다). 틀린 비밀번호와 없는 이메일은 같은 문장.
- ACC-4 합치기: 계정에 묶이지 않은 이 브라우저의 상품(휴지통 포함)·일정·확인한 알림을 계정 저장함으로 옮긴다. 같은 링크는 계정 저장함 것을 남긴다. 스크린샷 썸네일 파일도 옮긴다. 분석 횟수 기록은 옮기지 않는다. 옮긴 기기는 devices.merged_into로 계정 저장함을 가리킨다: 아이폰 단축어의 옛 코드(/api/ingest)는 계정 저장함에 담는다. 다른 계정의 저장함은 합치지 않는다.
- ACC-5 로그아웃: 이 브라우저는 빈 새 저장함(새 sid)을 쓴다. 계정 저장함은 그대로 남는다.
- ACC-6 비밀번호 찾기(/forgot-password): 재설정 메일(가입 여부는 알려 주지 않는다) → /reset-password#token_hash=… 에서 새 비밀번호 → 바꾸고 바로 로그인(ACC-3). Supabase 기본 메일은 프로젝트 팀원에게만 가므로 실제 사용자에게는 SMTP가 있어야 한다.
- ACC-7 설정 화면 맨 위 "계정" 카드: 로그인 전이면 선택이라는 안내와 [로그인]·[회원가입], 합쳐진 기기면 "계정으로 옮겨졌어요" 안내. 로그인 뒤면 이메일과 [로그아웃].
- 다른 사이트에서 온 POST(Origin이 다름)는 403으로 거절한다(로그인 CSRF).
- 알려진 한계: 확인 메일이 없어서 남의 이메일·없는 이메일로도 가입할 수 있다. 기기 코드를 아는 사람은 아이폰 단축어로 그 저장함에 담을 수 있다(코드는 비밀번호처럼 다룬다). 안드로이드 앱과 설치한 웹앱(start_url /saved)은 시작 화면 없이 저장함으로 연다.

## 5. 데이터 스키마 (supabase/migrations/0001_init.sql)
devices
  id uuid primary key            -- = sid 쿠키 값
  created_at timestamptz not null default now()
  last_seen_at timestamptz not null default now()

products
  id uuid primary key default gen_random_uuid()
  device_id uuid not null references devices(id) on delete cascade
  source text not null           -- 'musinsa' | '29cm' | 'wconcept' | 'coupang' | 'naver' | 'screenshot' | 'other' (coupang·naver는 M8, 0004)
  url text                       -- 스크린샷이면 null
  name text not null
  brand text
  image_url text                 -- 링크 상품의 외부 이미지 주소
  image_path text                -- 스크린샷 썸네일의 Storage 경로 <device_id>/<uuid>.webp
  price integer not null check (price >= 0)
  original_price integer
  category_main text not null
  category_sub text not null
  season text[] not null default '{}'
  color text
  formality text                 -- 'casual' | 'smart_casual' | 'formal' | null
  style_tags text[] not null default '{}'
  is_on_sale boolean not null default false
  sale_price integer
  discount_ends_at timestamptz
  discount_fetched_at timestamptz not null
  status text not null default 'saved'   -- 'saved' | 'purchased' | 'dropped'
  must_buy boolean not null default false
  must_buy_note text             -- 쓰지 않음(예약). 메모 기능은 뺐다. 스키마는 one-way door라 컬럼은 남기고 항상 null
  must_buy_at timestamptz
  deleted_at timestamptz         -- not null이면 휴지통
  created_at timestamptz not null default now()
  updated_at timestamptz not null default now()
  unique index (device_id, url) where url is not null
  index (device_id, deleted_at, created_at desc)

triggers                         -- 일정
  id uuid primary key default gen_random_uuid()
  device_id uuid not null references devices(id) on delete cascade
  text text not null             -- 원문
  title text not null            -- 날짜 표현을 뺀 이름
  event_date date not null       -- KST 달력 날짜
  notify_on date not null        -- event_date - 7일
  dismissed boolean not null default false
  created_at timestamptz not null default now()

alert_dismissals                 -- 확인한 알림
  device_id uuid not null references devices(id) on delete cascade
  alert_key text not null
  dismissed_at timestamptz not null default now()
  primary key (device_id, alert_key)

analysis_log                     -- 분석 횟수 제한
  id bigint generated always as identity primary key
  device_id uuid not null references devices(id) on delete cascade
  at timestamptz not null default now()
  ok boolean not null

- enum 값은 check 제약으로 지킨다.
- 모든 테이블 RLS 켜기, 정책 없음(anon·authenticated 접근 차단). 서버만 service role 키로 접근한다.
- §4.1(0005_accounts): devices.merged_into uuid(합쳐진 계정 저장함), accounts(user_id → auth.users, device_id unique → devices), 함수 merge_devices(p_from, p_to)(상품·일정·확인한 알림을 한 트랜잭션으로 옮긴다, service_role만 실행).
- §8.12(0006_events, 2026-12-26 승인): events(id, device_id → devices, name, props jsonb, dedupe_key, occurred_at). 지우거나 옮기지 않는 기록이다(상품 영구 삭제·계정 합치기와 무관). unique(device_id, dedupe_key)로 한 번만 셀 이벤트를 막는다. 마이그레이션이 기존 devices·accounts·products로 지난 기록을 채운다(props.backfill = true).
- §8.13(0007_email_alerts): accounts.email_alerts_at(켠 시각, null = 꺼짐)·email_alerts_token(메일의 끄기 링크), email_sends(id, device_id, product_id → products, kind, created_at, sent_at, unique(product_id, kind)). 이메일 주소는 두지 않는다.
- Storage 버킷 thumbnails는 private. 화면은 /api/images/<uuid>.webp로 받고, 라우트가 쿠키의 기기와 경로 앞부분(<device_id>/)을 확인한 뒤 내려준다. 응답 헤더 Cache-Control: private, max-age=31536000, immutable.
- 도메인 타입의 정본은 src/domain/product.ts의 zod 스키마. DB 행 ↔ 도메인 변환은 repo 안에서만.
- 카테고리 분류표: 이전 CATEGORY_TREE(상의·하의·아우터·원피스·신발·가방·액세서리) + MVP에서 더한 뷰티[스킨케어·메이크업·헤어/바디·향수]·식품[신선식품·가공식품·음료/간식·건강식품]·디지털/가전[휴대폰/태블릿·컴퓨터·음향·생활가전]·리빙[가구·주방·생활용품·인테리어]·취미/스포츠[운동·캠핑/아웃도어·도서/문구·게임/취미] + 기타(맨 끝). 정본은 src/domain/product.ts. 기존 상품은 다시 분류하지 않는다.
- 0003_mvp.sql: products 분류 check 제약을 새 표로 교체, triggers.interpretation jsonb null 추가(일정 해석 결과, §8.5).
- M8 분류표 확장(쿠팡·네이버 쇼핑 상품): 대분류 언더웨어·홈웨어[속옷·잠옷/홈웨어·양말](원피스 뒤)·반려동물[사료/간식·용품·기타]·유아·출산[기저귀/위생·의류·장난감/용품·기타](취미·스포츠 뒤, 기타 앞). 소분류 신발 샌들/슬리퍼, 디지털·가전 카메라·웨어러블·주방가전(생활가전에서 주방 가전을 나눔), 리빙 침구·욕실/청소. 소분류가 둘 이상인 대분류(언더웨어·홈웨어 제외)는 맨 끝에 '기타'를 둔다: 대분류는 맞는데 소분류가 없으면 '<대분류> > 기타', 어떤 대분류도 안 맞을 때만 '기타 > 기타'.
  - 분류 기준: 쇼핑몰의 분류가 아니라 사용자가 무엇을 결정하는지(물건의 종류)로 나눈다. 가격·브랜드·할인 같은 속성은 분류에 넣지 않는다. 대분류는 쿠팡·네이버 대분류와 비슷한 이름으로 15개 안팎, 소분류는 3~8개. 이름 바꾸기·삭제 없이 더하기만 한다(DB 값·check 제약·폴더 주소에 이름이 그대로 들어가므로). 배포 뒤 '<대분류> > 기타'에 쌓이는 상품을 보고 나눈다.
- 0004_taxonomy_sources.sql: products 분류 check 제약을 M8 표로, source check 제약에 coupang·naver를 더해 교체. 0003의 쌍과 0001의 출처를 모두 포함하므로 기존 상품은 그대로 통과한다.

## 6. 분석기 (이식)
- ../pulse-team/src/modules/a/extractor/*, classifier.ts와 관련 테스트(tests/a/realExtractor, thumbnail, acceptance의 분석 부분)를 src/server/extractor/로 옮긴다. 동작은 바꾸지 않는다:
  - SSRF 방어(사설·예약 주소 차단, 리다이렉트마다 재검사), robots.txt 준수(무신사만 예외), 12초·2MB 제한
  - 메타·JSON-LD·__NEXT_DATA__·본문 → Claude 구조화 출력, JSON-LD 가격 우선, 분류표 밖이면 규칙 분류기
  - 사이트가 막으면 Anthropic web_fetch 도구로 재시도, 그래도 안 되면 "스크린샷으로 추가해 주세요"
  - 스크린샷: JPG·PNG·GIF·WEBP, 상품 사진 영역(imageBox)을 sharp로 잘라 600px WEBP
  - JSON 스키마는 이전 llm.ts 그대로. 모델과 프롬프트는 아래 EXT-2·EXT-3에 따라 바꿨다.
- 바꾸는 점:
  - 썸네일 저장소 = Supabase Storage(§5). 영구 삭제 때 같이 지운다.
  - 분석하는 라우트(/api/products POST, /api/ingest, /share, 할인 새로고침)는 export const maxDuration = 300(Vercel Hobby 최대). 모델 호출 타임아웃 60초, web_fetch 이어 받기 최대 3턴.
  - 분석 횟수 제한: 기기당 하루(KST) 40회, 전체 하루 400회. env(LIMIT_PER_DEVICE, LIMIT_GLOBAL)로 조절. 넘으면 "오늘 분석 횟수를 다 썼어요. 내일 다시 시도해 주세요."
  - wconcept.co.kr 도메인은 source = 'wconcept'. M8: 쿠팡(coupang.com·coupa.ng)은 'coupang', 네이버 쇼핑(EXT-1의 네이버 쇼핑 도메인)은 'naver'. 그 도메인이거나 하위 도메인일 때만 맞고, 기기에서 읽은 페이지(§14 PAGE)는 도착 주소(finalUrl)로 정한다. 도메인 목록은 src/server/extractor/source.ts 하나에 두고 EXT-1 판정과 같이 쓴다.
  - EXT-1 링크로 읽을 수 없는 쇼핑몰(쿠팡: coupang.com·coupa.ng, 네이버 쇼핑: smartstore·brand·shopping·shoppinglive.naver.com과 그 하위 도메인)은 페이지 가져오기·web_fetch를 하지 않고 바로 "<쿠팡|네이버 쇼핑>은 링크로 불러올 수 없어요. 상품 화면을 스크린샷으로 추가해 주세요."라고 알린다. 분석 횟수를 쓰지 않는다. 짧은 주소는 리다이렉트 도착지마다 다시 판정한다. (이유: 쿠팡은 Akamai가 서버 요청을 403으로 막고, 네이버 쇼핑은 robots.txt가 모든 봇을 막는다. 스크린샷 분석은 사이트와 무관하게 된다.)
  - EXT-2 쇼핑 전반을 담는다. 분류표(§5)에 맞게 분류하고, 패션이 아니면 계절·격식·스타일 태그는 비운다. 표 밖이면 규칙 분류기, 그래도 없으면 기타 > 기타.
  - EXT-3 분석 모델은 claude-sonnet-5-5(응답 속도). JSON-LD Product가 있으면 모델에 넘기는 본문 텍스트는 3,000자까지만(없으면 9,000자).
  - mock 분석기는 유지한다(키 없이 개발·테스트).
- 이전 코드의 onProductChanged(메모리 이벤트)는 옮기지 않는다. 서버리스 인스턴스끼리 공유되지 않고, 알림은 조회할 때 계산하므로 필요 없다.

## 7. 입력 경로
### 7.1 웹 담기 — 저장함 하단 입력창
- 첫 화면은 저장함(/saved)이다(처음 온 브라우저는 그 앞에 시작 화면, §4.1 ACC-0). 담기 전용 화면은 없고, 저장함 화면(/saved, /saved/[folder]) 하단에 고정된 입력창으로 담는다. 저장된 상품을 보면서 바로 담는 구조.
- 배치: 평소에는 한 줄(클립 버튼 + 입력칸 + 보내기). 포커스하거나 이미지를 넣으면 위로 펼쳐져 미리보기가 보인다. 모바일은 하단 탭바 바로 위, 데스크톱은 본문 하단 가운데(최대 너비 720px). 휴대폰 키보드가 올라오면 입력창도 같이 올라간다(visualViewport). 마지막 카드가 입력창에 가리지 않게 본문 아래 여백을 둔다.
- 이미지는 저장함 화면 어디에 끌어다 놓아도 입력창으로 들어간다.
- 담기에 성공하면 목록을 다시 불러오고, 상품이 들어간 폴더(폴더 안이면 새 카드)를 잠깐 강조한다.
- 입력창 동작은 이전 InputView 그대로: 텍스트 속 첫 https 링크, 이미지 첨부(버튼·드래그·붙여넣기, 여러 장), 미리보기·빼기, Enter 전송(한글 조합 중 제외), "업로드 중" 팝업, 성공 토스트 "'상의' 폴더에 담았어요 · 보러 가기", 실패 문장 표시.
- 이미지는 올리기 전에 브라우저에서 줄인다: 긴 변 2000px, JPEG 품질 0.85, 3.5MB 이하. Vercel 함수의 요청 본문 한도가 4.5MB다.
### 7.2 안드로이드 공유하기
- manifest share_target → POST /share (multipart: title, text, url, file). 이전 src/app/share/*를 이식: "업로드 중" HTML을 먼저 스트리밍하고, 끝나면 /saved?shared=<대분류> 또는 /saved?shareError=<문장>으로 이동. 링크는 url → text → title 순서로 첫 http(s) 주소, 끝 문장부호 제거.
- PWA: 이름 "위시핀", 아이콘 192·512(any)와 512(maskable)(§10.1 BRAND-2), display standalone, 캐시 없는 최소 서비스 워커.
- 실기기 확인 항목: 설치된 웹앱의 /share 요청에 sid 쿠키가 실리는지. 안 실리면 서비스 워커가 /share POST를 가로채 IndexedDB에 둔 코드를 x-scrap-code 헤더로 붙여 다시 보내는 방식으로 바꾼다(바꾸기 전에 묻는다).
- 큰 이미지로 413 오류가 나면 사람에게 먼저 묻는다(서비스 워커에서 압축 / Vercel의 큰 요청 본문 옵션).
### 7.3 아이폰 단축어
- POST /api/ingest, 헤더 x-scrap-code. 본문은 JSON {url} 또는 multipart file.
- 응답은 항상 HTTP 200 JSON: 성공 {ok: true, name, category} / 실패 {ok: false, error}. 단축어가 error 문장을 알림으로 보여 줄 수 있게.
- 설정 화면 "아이폰 단축어" 카드: [설치 안내 보기](§8.10 아이폰 모달) + [코드 복사](대비책). 단축어 링크는 app_settings 표 → env NEXT_PUBLIC_IOS_SHORTCUT_URL 순서로 읽고, 비어 있으면 모달의 단축어 단계에 "준비 중이에요".
- 단축어는 사람이 만든다. docs/IOS_SHORTCUT.md에 만드는 법을 쓴다: 첫 동작 = 텍스트(기기 코드) + 가져오기 질문, 입력에 URL이 있으면 JSON {url}, 없으면 이미지를 JPEG로 바꿔 multipart file, 헤더 x-scrap-code, 결과의 name 또는 error로 알림.

## 8. 기능 명세 (EARS. ID를 테스트 이름에 쓴다)
### 8.1 저장함 (/saved, /saved/[folder])
- SAV-1 저장함과 폴더 화면 위에 칩 줄을 둔다: [전체 N] → [무조건 살 것 N](SAV-2) → 상품이 있는 대분류 칩(분류표 순서, 개수). 칩은 /saved/all(전체)과 /saved/<폴더>로 가는 링크이고 고른 칩을 진하게 보인다. 메인(/saved)에서는 아무 칩도 고르지 않은 상태이고 칩 아래에 폴더 카드 그리드(SAV-7)를 보인다. 폴더 화면에서는 칩 아래에 그 폴더의 상품 그리드 하나(휴대폰 2열). [전체](/saved/all) 그리드는 SAV-4 정렬. 개수는 휴지통 상품을 세지 않는다. #p-<id>로 오면 그 카드로 스크롤하고 잠깐 강조한다. 폴더로 들어오면 고른 칩이 보이도록 칩 줄을 옮기고, 제목 위에 메인으로 돌아가는 "‹ 저장함" 링크를 둔다. 메인에서 담기에 성공하면 "'<대분류>' 폴더에 담았어요 [보러 가기]"(→ /saved/<대분류>#p-<id>).
- SAV-2 결정 대기인 무조건 살 것 상품이 있으면 [전체] 바로 뒤에 "무조건 살 것" 칩을 보여 준다(카테고리 무관, 개수 = 결정 대기 별 상품).
- SAV-3 메인 폴더 그리드 아래에 "휴지통 (N)" 링크를 보여 준다. 0개면 흐리게.
- SAV-4 폴더 안: 같은 칩 줄(그 폴더가 고른 칩) 아래에 소분류 칩(2개 이상일 때), 정렬 = 무조건 살 것 → 결정 대기 → 최신순. 폴더가 비면 저장함으로 돌아간다.
- SAV-5 아무것도 없으면 "담은 상품이 없어요. 아래 입력창에 링크나 스크린샷을 넣어 주세요."와 입력창을 가리키는 표시를 보여 준다. 데스크톱에서는 입력창에 자동 포커스.
- SAV-6 (M7에서 뺐다) 폴더 안 "무조건 살 것 보기" 체크박스는 [무조건 살 것] 칩으로 대신한다.
- SAV-7 (M9) 메인 폴더 카드 그리드(휴대폰 2열, 넓으면 3~4열). 순서: [무조건 살 것](SAV-2와 같은 조건) → [전체] → 상품이 있는 대분류(분류표 순서). 카드 = 정사각 모자이크 썸네일 + 폴더 이름 + "N개 · 결정 대기 N"(무조건 살 것은 "N개"). 개수는 휴지통을 뺀 전부(끝난 상품 포함). 모자이크는 그 폴더를 SAV-4로 정렬한 앞 4개: 1개 = 꽉 채움, 2개 = 좌우 반, 3개 = 왼쪽 큰 칸 + 오른쪽 작은 두 칸, 4개 이상 = 2×2. 사진이 없는 상품 칸은 대분류 선 아이콘. 카드는 /saved/all, /saved/<폴더>로 가는 링크.
- SAV-8 할인 기간 안내: 저장함 메인(상품이 있을 때) 휴지통 링크 아래, 카드 ⋯ 메뉴의 '할인 종료일' 밑에 작은 회색 글씨로 "할인 기간은 판매 페이지에 적혀 있을 때만 보여요. 상시 할인은 표시되지 않아요."를 보인다.
### 8.2 상품 카드
- CARD-1 사진, 브랜드, 이름(2줄), 할인율(빨간 글자, 할인 중이고 정가가 더 비쌀 때만, 반올림 1% 이상) + 가격 + 정가 취소선. 사진이 없으면 대분류 선 아이콘. (M11) 링크 상품은 사진과 브랜드·이름·가격 묶음이 모두 원래 페이지를 새 탭으로 여는 링크다. 별·⋯·결정 버튼은 링크 밖에 둔다. 주소가 없는 스크린샷 상품은 링크가 없다.
- CARD-2 사진 위 할인 배지(짧게): 종료일이 있으면 "N일 남음" / "오늘 마감"(2일 이하 강조). 할인 중인데 종료일이 없으면 "할인 중". 일수는 KST 달력 기준. ('뭐 사지?'의 MB-3 문장은 그대로 "할인 N일 후 종료")
- CARD-3 결정 대기면 [샀어요] [포기했어요], 결정했으면 상태 + [되돌리기].
- CARD-4 ⋯ 메뉴의 [할인 다시 확인]은 링크 상품만. 스크린샷 상품은 흐리게 두고, 누르면 모델 호출하지 않고 "링크로 담은 상품만 할인을 다시 확인할 수 있어요".
- CARD-5 ⋯ 메뉴의 [할인 종료일] 입력·수정·모름으로: 할인 중인 결정 대기 상품만, 오늘 이후 날짜만, 그날 23:59:59 KST로 저장. 새로고침 결과에 종료일이 없으면 직접 넣은 미래 종료일을 유지한다.
- CARD-6 사진 오른쪽 위의 [무조건 살 것] 별 토글(§8.3)과 브랜드 줄 오른쪽 [⋯] 메뉴. ⋯ 메뉴는 바텀시트(데스크톱은 가운데 창): 할인 종료일(CARD-5), 할인 다시 확인(CARD-4), 쇼핑몰에서 보기(링크 상품), 삭제(§8.4), 닫기.
- CARD-7 (M12) ⋯ 메뉴의 [링크 넣기](스크린샷 상품)·[링크 바꾸기](링크 상품)에 쇼핑몰 주소를 넣는다. 분석하지 않는다(이름·가격·할인 그대로, 횟수 안 씀). 출처는 주소로 정하므로(모르는 쇼핑몰은 other) 스크린샷 상품은 링크 상품이 되고 CARD-1 링크·CARD-4 할인 다시 확인이 된다. http(s)만. 같은 기기의 다른 상품이 쓰는 링크면 "이미 저장함에 있는 링크예요.", 휴지통 상품이면 "휴지통에 있는 상품의 링크예요. 휴지통에서 지우고 다시 넣어 주세요." DB 스키마는 그대로((source = 'screenshot') = (url is null)을 지킨다).
### 8.3 무조건 살 것
- MB-1 카드 사진 오른쪽 위의 [무조건 살 것] 버튼을 누르면 바로 켜고 끈다(메모·입력 단계 없음). must_buy_at에 켠 시각을 남기고, 끄면 지운다.
- MB-2 무조건 살 것 상품은 그 버튼이 포인트 색으로 채워진 별로 보이고(별 배지를 겸한다), 저장함·추천·정리 카드에서 먼저 정렬한다.
- MB-3 결정 대기인 무조건 살 것 상품이 다음 상태면 "무조건 살 것 알림"을 만든다(위가 우선): (a) 할인 종료까지 3일 이하(MUST_BUY_ENDING_DAYS = 3) (b) 할인 중(종료일 미정 포함).
- MB-4 알림 키 = mustbuy:<상품 id>:<a|b>:<종료일 YYYY-MM-DD 또는 none>. [확인]을 누르면 alert_dismissals에 저장하고, 이유나 종료일이 바뀌면 다시 뜬다.
- MB-5 샀어요·포기·삭제되면 그 상품의 알림은 사라진다(조회할 때 계산하므로 자동).
- MB-6 '뭐 사지?' 화면의 "무조건 살 것" 섹션: 알림이 있는 상품 먼저, 그 아래 "할인 소식을 기다리는 중 N개"(접어 둠).
### 8.4 휴지통 (/trash)
- TR-1 삭제를 누르면 확인창 없이 휴지통으로 옮기고(deleted_at = 지금), 5초 동안 [되돌리기] 토스트를 띄운다.
- TR-2 휴지통 상품은 저장함·알림·정리 카드·추천·배지에서 모두 빠진다.
- TR-3 휴지통 화면: 최근 삭제 순, 카드마다 "N일 후 영구 삭제", [복원] [영구 삭제]. 위쪽에 [휴지통 비우기](확인창).
- TR-4 삭제 후 30일(TRASH_DAYS)이 지나면 영구 삭제한다. 휴지통·저장함을 조회할 때 지연 정리한다(크론 없음). 영구 삭제 때 Storage 썸네일도 지운다. 조회할 때의 정리는 응답을 보낸 뒤에 해도 된다. 정리 전이라도 30일 지난 상품은 휴지통 목록·개수에 넣지 않는다.
- TR-5 휴지통에 있는 상품과 같은 링크를 다시 담으면, 다시 분석하지 않고 복원하고 "휴지통에 있던 상품을 다시 꺼냈어요"라고 알린다. 휴지통 밖에 같은 링크가 있으면 기존 상품을 돌려주고 "이미 담은 상품이에요"라고 알린다.
- TR-6 "포기했어요"는 휴지통과 별개다. 결정 기록으로 폴더에 남는다.
### 8.5 일정 해석과 추천 (MVP: Haiku 해석)
- SCH-1 일정 문장은 저장할 때 한 번 claude-haiku-5-5가 구조화 출력으로 읽는다: {date, title, interpretation: {occasion, categories[{main, sub}], keywords, formality, styleTags}}. 입력은 오늘(KST)·요일과 원문(<note> 안, 신뢰하지 않는 데이터). 결과는 분류표로 다시 검사하고 triggers.interpretation에 저장한다. 키가 없거나 EXTRACTOR=mock이거나 호출이 실패하면 이전 schedule.ts 규칙(오늘·내일·모레·글피, 이번주·다음주·다다음주 X요일, X요일, M월 D일, M/D, YYYY-MM-DD, N일 후, N주 후)과 행사 7종으로 읽는다. 날짜를 못 읽으면 날짜 선택칸을 쓴다. 지난 날짜는 거절한다.
- SCH-2 실시간 미리보기는 없다. [추가]를 누르면 "읽는 중…"을 보이고, 저장되면 "12월 9일 (수) 결혼식으로 저장했어요".
- SCH-3 추천(src/lib/recommend.ts): 결정 대기만, 계절이 안 맞으면 제외. 해석에 기준이 있으면 하나는 맞아야 함. 점수: 소분류 일치 4, 대분류만 2, 키워드(이름·브랜드·소분류·태그) 3, 스타일 태그 3, 격식 2/1, 계절 1, 무조건 살 것 2, 할인 1, 일정 전 할인 종료 +1. 최대 6개, 이유 칩. interpretation이 없는 옛 일정은 행사 7종(결혼식·면접·출근·데이트·파티·여행·운동) 규칙을 변환해 쓴다.
- SCH-4 일정 7일 전부터 "지금 볼 일정", 그 전은 "예정된 일정", 확인하면 "확인한 일정"(다시 보기 가능). 지난 일정은 빠진다. 일정을 지울 수 있다.
- SCH-5 지금 볼·예정된 일정에 [날짜 고치기]를 둔다. PATCH /api/triggers/:id {date}로 바꾸고 알림 날짜도 다시 계산한다(지난 날짜·형식 오류는 400, 다른 기기는 404).
### 8.6 '뭐 사지?' 화면 (/alerts)과 배지 — 앱 안 알림만
- NOTI-1 메뉴 이름은 '뭐 사지?'(쇼핑백 아이콘). 경로 /alerts와 API 이름은 그대로. 화면 순서: 일정 입력칸('어떤 일정이 있나요?') → 지금 볼 일정 → 무조건 살 것(§8.3) → 예정된 일정 → 확인한 일정.
- NOTI-2 '뭐 사지?' 탭 배지 = 확인하지 않은 무조건 살 것 알림 수 + 확인하지 않은 지금 볼 일정 수. 정리 탭 배지 = 정리 카드 수.
- NOTI-3 배지는 앱을 열 때, 창이 다시 포커스될 때, 알림·정리·상품 카드에서 무언가 바꿨을 때 다시 센다. 계산은 조회 시점에 서버에서 한다(크론·푸시 없음).
- NOTI-4 브라우저 탭 제목에 '뭐 사지?' 배지 수를 붙인다: "(2) 위시핀".
### 8.7 정리 카드 (/cards) (이전 b-3 이식)
- CLN-1 대상: 결정 대기 + 할인 중 + 종료까지 24시간 이내(CLEANUP_HOURS = 24). 정렬: 무조건 살 것 먼저, 그다음 임박순.
- CLN-2 카드 3장 겹침, 100px 넘게 끌면 결정(오른쪽 = 샀어요, 왼쪽 = 포기했어요), 버튼, ←/→ 키, 스탬프, 5초 되돌리기, 진행률, "할인 종료까지 N시간 M분"(30초마다 갱신), 할인율, "상품 페이지 열기", 빈 상태.
### 8.8 설정 (/settings)
- SET-1 (MVP, M10) 계정 카드(§4.1 ACC-7, 맨 위), (로그인했을 때) 이메일 알림 카드(§8.13 MAIL-1), 아이폰 단축어 카드(§7.3, [설치 안내 보기]·[코드 복사]), (웹) 안드로이드 앱 받기 카드([설치 안내 보기] → §8.10 안드로이드 모달. 크롬 웹앱 설치 안내는 그 모달 안으로 옮겼다, INS-7), (앱 안) 스크린샷 자동 담기, 사용법([사용법 보기] → /guide, [사용법 다시 보기]), 휴지통 바로가기. '내 기기 코드'·'다른 기기에서 이어 쓰기'·'분석 모드' 카드는 없다. 데모 모드는 워드마크 옆 작은 '데모' 표시로 알린다.
### 8.9 첫 실행 온보딩 (ONB)
- ONB-1 처음 열면(localStorage onboarding:v1 없음) 전체 화면 슬라이드를 띄운다. [건너뛰기]·[시작하기]로 닫으면 다시 뜨지 않는다. /share 화면과 시작·로그인 화면(/, /login, /signup, /forgot-password, /reset-password)에는 띄우지 않는다. 웹과 앱은 각자 한 번씩 본다.
- ONB-2 슬라이드: 한 줄 소개 + AI 분석 → 담는 법(웹: 입력창·스크린샷·아이폰 단축어 / 앱: [공유] → 위시핀·입력창) → 메뉴 4개 → (앱만) 스크린샷 자동 담기 [지금 켜기 → /settings#screenshot-watch]·[나중에] → 시작. 문구는 해요체이고 humanize-korean으로 다듬었다.
- ONB-3 설정의 [사용법 다시 보기]나 사용법 화면의 [처음 안내 다시 보기]로 다시 연다. 스와이프·←/→·Esc, role=dialog·aria-modal, 포커스 가둠, 움직임 줄이기를 지킨다.
### 8.10 휴대폰 설치 안내 (INS, M10)
- INS-1 데스크톱 사이드바(내비) 맨 아래에 "휴대폰에서도 담기" 카드(한 줄 설명 + [안드로이드]·[아이폰]). 640px 이하(하단 탭바)에서는 숨기고, 안드로이드 앱 안(UA ScrapAndroid)에서는 그리지 않는다. 설정 카드의 [설치 안내 보기]와 저장함 아래 "아이폰에서 쓰고 싶으신가요?"도 같은 모달을 연다.
- INS-2 안드로이드 모달 7단계: 앱 받기 → 다운로드 확인 → 출처 허용("이 출처 허용") → 설치(Play 프로텍트 "무시하고 설치") → 공유로 담기(→ "위시핀") → (선택) 스크린샷 자동 담기(사진 '모두 허용', 알림) → (선택) 사용 정보 접근 + 앱 고르기. 선택 단계에는 '선택' 표시.
- INS-3 아이폰 모달 5단계: 아이폰에서 열기 → 단축어 추가 → 코드 붙여넣기 → 처음 한 번 '항상 허용' → "담았어요: 상품명" 확인.
- INS-4 가운데 모달(휴대폰은 아래 시트), 단계마다 단순화한 폰 화면 SVG(토큰 색만, 누를 곳은 파란 테두리) + 짧은 설명, "n/N", [이전]/[다음]/[완료], ←/→/Esc, role=dialog·aria-modal, 포커스 가둠. 주소에 ?install=android|ios가 있으면 열고 주소창에서 그 값만 지운다. 그 첫 화면에는 온보딩을 띄우지 않는다(봤음으로 남기지 않는다).
- INS-5 PC에서는 첫 장에 QR(<origin>/saved?install=<기기>, 다크 모드에서도 밝은 바탕). 휴대폰에서는 QR 대신 [APK 받기](NEXT_PUBLIC_ANDROID_APK_URL)·[단축어 추가하기](모달이 뜰 때 /api/me로 코드를 받아 두고, 누른 순간 클립보드에 복사한 뒤 iCloud 링크로 이동). 값이 없으면 "준비 중이에요".
- INS-6 첫 장에 저장함 한 줄: PC "휴대폰에는 새 저장함이 생겨요. 같은 계정으로 로그인하면 PC와 같은 저장함을 써요." / 휴대폰 안드로이드 "앱에는 새 저장함이 생겨요. 같은 계정으로 로그인하면 같은 저장함을 써요." (게스트는 기기마다 따로, 로그인하면 합쳐진다, §4.1)
- INS-7 안드로이드 첫 장 아래 "앱 설치가 어렵다면 → 크롬에서 앱 설치": 크롬으로 열기(삼성 인터넷은 공유 목록에 안 뜸) → ⋮ → 앱 설치 → 공유 3단계. 쿠팡·네이버와 스크린샷 자동 담기는 앱에서만 된다고 알린다.
- INS-8 카드·모달 어디에도 기기 코드를 글자로 그리지 않는다(§4).

### 8.12 사용 지표 (LOG, M13)
- LOG-1 접속: Vercel Web Analytics(@vercel/analytics의 <Analytics />)로 방문·페이지뷰를 센다. 안드로이드 앱(WebView)도 같은 화면이라 함께 잡힌다. 외부 도구에는 기기 코드·이메일을 보내지 않는다.
- LOG-2 guest_started: 계정이 없는 기기가 상품을 처음 저장할 때 한 번(dedupe_key guest_started). 첫 방문이 아니라 첫 저장이 '게스트 시작'이다.
- LOG-3 signed_up: 가입에 성공하면 계정 저장함 기기로 한 번(dedupe_key signed_up).
- LOG-4 product_saved {channel: web | app | share | ios, kind: link | screenshot, restored, productId}: 새로 저장했거나 휴지통에서 되살렸을 때(restored: true). 이미 있는 상품(duplicate)은 세지 않는다. channel = /api/products(UA로 web·app) · /share · /api/ingest.
- LOG-5 shop_opened {from: photo | info | menu | alerts | cards, productId}: 판매 페이지를 열 때(클라이언트). photo·info·menu = 상품 카드, alerts = '뭐 사지?', cards = 정리 카드.
- LOG-6 card_action {action, view: saved | cards, productId}: 상품 카드(saved) 버튼을 누르거나 정리 카드(cards)에서 정할 때·되돌릴 때(클라이언트). action = purchased · dropped · undo · must_buy_on · must_buy_off · menu · refresh · set_end · set_link · delete.
- LOG-7 서버 이벤트(LOG-2~4)는 기록에 실패해도 담기·가입을 막지 않는다. 담기 이벤트는 응답 뒤에 기록한다(담기 속도). 클라이언트 이벤트(LOG-5·6)는 POST /api/events로 보내고 실패를 화면에 알리지 않는다.
- LOG-8 이벤트 이름·props는 src/domain/event.ts의 zod 스키마만 받는다. props에 상품 링크·이메일·기기 코드를 넣지 않는다(상품 번호 productId는 넣는다). 클라이언트 이벤트의 productId·view는 배포 전에 열어 둔 화면을 위해 없어도 받는다.
- LOG-9 사용자 수는 coalesce(devices.merged_into, events.device_id)로 센다(계정으로 합친 기기는 한 사람). 집계 SQL은 docs/METRICS.md.
- LOG-10 email_sent {productId, kind: sale_ending | saved_reminder}: 알림 메일을 보낸 뒤(§8.13).
- LOG-11 email_clicked {productId, kind}: 메일의 [살지 정하기]로 들어왔을 때. 누를 때마다 한 줄이고, 로그인하지 않은 브라우저에서 열어도 알림을 받은 계정으로 센다.
- LOG-12 email_unsubscribed {from: mail | settings}: 켜져 있던 알림을 껐을 때.
- LOG-13 북극성 지표 '다시 꺼낸 상품 수': 저장한 다음 날(KST) 이후에 판매 페이지를 열었거나(shop_opened), 샀어요·포기했어요·무조건 살 것 켜기(card_action purchased·dropped·must_buy_on)를 누른 상품 수. 같은 상품은 한 번만 센다. 저장한 날은 처음 저장한 날이다(휴지통에서 되살려도 그대로). 무조건 살 것 끄기·되돌리기·메뉴·삭제 등은 세지 않는다. 상품 번호를 남기기 시작한 M16 배포 뒤부터 셀 수 있다.
- LOG-14 KPI '3일 후 다시 꺼낸 사용자 수'(저장한 주별 누적, 월요일 시작): 그 주(KST)에 처음 저장한 상품을 저장 3일 뒤(KST 날짜 차이 3일 이상)부터 언제든지 한 번이라도 다시 꺼낸 사용자 수. 끝나는 기한은 없다. '다시 꺼냄'과 저장한 날의 기준은 LOG-13과 같고, 사용자는 LOG-9로 센다. 한 주 안에서는 여러 번 누르거나 여러 상품을 눌러도 한 명이고, 여러 주에 저장한 상품을 다시 꺼내면 주마다 센다. 지난 주의 값도 계속 늘 수 있다. LOG-13처럼 상품 번호를 남기기 시작한 M16 배포 뒤에 누른 기록부터 셀 수 있다. 북극성 지표는 LOG-13 그대로다.
- 메일 열람은 세지 않는다: 애플 메일이 사용자 대신 미리 열어서 숫자가 부풀려진다. 클릭(LOG-11)으로 본다.

### 8.13 이메일 알림 (MAIL, M15)
- MAIL-1 설정에 "이메일 알림" 카드와 스위치 [이메일로 받기]를 둔다. 로그인했을 때만 보이고 기본은 꺼짐이다. 켠 시각을 accounts.email_alerts_at에 남긴다. 가입할 때 이메일이 본인 것인지 확인하지 않으므로(§4.1) 직접 켠 사람에게만 보내고, 모든 메일에 끄기 링크를 넣는다.
- MAIL-2 "할인이 끝나가요"(sale_ending): 할인 중이고 마지막 날(KST)이 내일인 결정 대기 상품. 실행이 빠졌으면 당일에 보낸다. 0시에 끝나는 할인은 전날이 마지막 날이다. 종료일을 모르면 보내지 않는다.
- MAIL-3 "이 상품은 어때요?"(saved_reminder): 담은 지 3일 된 결정 대기 상품(담은 날과 오늘의 KST 날짜 차이). 실행이 빠지거나 MAIL-4 한도에 걸리면 이틀 안에(5일째까지) 보내고, 그 뒤에는 보내지 않는다. 새 상품을 추천하지 않는다.
- MAIL-4 메일 한 통에 상품 하나. 한 사람에게 하루 3통까지: 할인 알림(오늘 끝나는 것 먼저) → 저장 알림, 같으면 무조건 살 것 먼저. 두 조건이 겹치면 할인 알림만 보낸다. 샀어요·포기했어요·휴지통 상품은 뺀다. 보낼 상품이 없으면 보내지 않는다.
- MAIL-5 상품 하나에 같은 알림은 한 번. 할인 알림을 받은 상품에는 저장 알림을 보내지 않는다. 보내기 전에 email_sends에 행을 넣어 예약 실행이 겹쳐도 두 번 보내지 않는다. 확실히 안 나갔을 때만 행을 지워 다음 날 다시 보낸다.
- MAIL-6 하루 한 번(vercel.json 예약 실행, UTC 0시 = 한국 시간 9시대) GET /api/cron/email이 보낼 상품을 찾아 보낸다. CRON_SECRET이 맞아야 돈다. SMTP_USER·SMTP_PASS·CRON_SECRET·우리 주소 중 하나라도 없거나 틀리면 설정 카드도 발송도 쉬고, 나머지 기능은 그대로 된다. 한 번에 400통·4분까지. 설정은 docs/EMAIL.md.
- MAIL-7 메일의 [살지 정하기]는 /mail#s=<발송 번호>로 온다. 클릭을 기록하고, 이 브라우저가 그 저장함이면 /saved/all#p-<id>로, 아니면 로그인 안내를 보여 준다. 화면의 스크립트가 기록하므로 메일 검사 프로그램이 링크만 미리 여는 것은 세지 않는다.
- MAIL-8 메일의 끄기 링크 /mail/off#t=<토큰>에서 [알림 끄기]를 누르면 로그인 없이 꺼진다. 메일 앱의 [수신 거부] 버튼(List-Unsubscribe, RFC 8058)도 된다. 여는 것만으로는 꺼지지 않는다.
- MAIL-9 제목에 상품 이름을 넣는다. 본문은 사진(https만)·브랜드·이름·마지막으로 확인한 가격·[살지 정하기]·보낸 곳·끄기 링크. 가격과 기간은 쇼핑몰에서 확인하라고 적는다.

## 9. API (모두 기기 범위. 다른 기기의 id는 404. 오류는 {error: 사용자에게 보여 줄 한국어 문장})
- GET /api/me → {code, mode: 'real' | 'mock'}
- (MVP에서 삭제) POST /api/link
- GET /api/products?folder=<대분류 | mustbuy | all>&sub=<소분류>
- POST /api/products  JSON {url, page?} | multipart file → 201 {product, notice?: 'restored' | 'duplicate'}
  - page = {finalUrl: http(s) 주소, html: 500KB 이하}: 안드로이드 앱이 기기에서 읽은 페이지(§14 PAGE). 있으면 서버는 아무것도 가져오지 않고 그 HTML로 분석한다.
  - 오류 본문에 code?: 'needs_page'가 붙을 수 있다: EXT-1 쇼핑몰 링크만 왔을 때(400, 횟수 안 씀), 짧은 주소(naver.me 등)가 EXT-1 쇼핑몰로 이어졌을 때·서버가 막혀 웹 페치도 실패했을 때(422). 웹은 문장만 보여 주고, 앱은 기기에서 읽어 page와 함께 다시 보낸다.
- PATCH /api/products/:id  {status} | {refreshDiscount: true} | {discountEndsOn: 'YYYY-MM-DD' | null} | {mustBuy: boolean} | {url: string}(CARD-7)
- DELETE /api/products/:id → 휴지통으로
- GET /api/trash · POST /api/trash/:id/restore · DELETE /api/trash/:id · DELETE /api/trash
- GET /api/alerts → {mustBuy: {active[], waiting[]}, schedule[], badge: {alerts, cards}}
- POST /api/alerts/dismiss {key}
- POST /api/triggers {text, date?} → 저장할 때 해석(§8.5) · PATCH /api/triggers/:id {dismissed} | {date} · DELETE /api/triggers/:id
- GET /api/cards
- GET /api/images/:name
- POST /api/ingest (아이폰, 헤더 x-scrap-code, §7.3). 합쳐진 기기의 코드면 계정 저장함에 담는다(§4.1 ACC-4).
- POST /api/auth/signup {email, password} → {ok, merged} + sid 교체 · POST /api/auth/login {email, password} → {ok, merged} + sid 교체 · POST /api/auth/logout → {ok} + 새 sid · POST /api/auth/forgot {email} → {ok} · POST /api/auth/reset {tokenHash, password} → {ok, merged} + sid 교체 (§4.1)
- POST /share (안드로이드, §7.2)
- POST /api/events {name: shop_opened | card_action, props} → 204 (§8.12 LOG-5·6). 모르는 이름·props는 400.
- POST /api/email/alerts {enabled} → {enabled} · POST /api/email/click {id} → {href: 경로 | null} · POST /api/email/off {token}(또는 ?t=<토큰>) → {ok} · GET /api/cron/email(Authorization: Bearer CRON_SECRET) → {recipients, sent, failed, stoppedEarly} (§8.13)
### 8.11 사용법 (/guide, GUIDE) (M11)
- GUIDE-1 데스크톱 사이드바 맨 아래에 '사용법' 메뉴(? 아이콘)를 둔다. 640px 이하에서는 탭바를 4칸 그대로 두고, 화면 오른쪽 위에 ? 버튼(aria-label '사용법', 44px)을 띄운다. 시작·로그인 화면에는 보이지 않는다.
- GUIDE-2 번호 붙은 단계: 상품 담기(웹: 링크·스크린샷·아이폰 단축어 / 앱: [공유]·입력창·자동 담기) → 저장함에서 모아 보기 → 쇼핑몰에서 다시 보기(CARD-1) → 무조건 살 것 → 샀는지 정하기 → 뭐 사지? → 정리 → 삭제와 휴지통. 해당 화면으로 가는 링크를 단다. 문구는 src/lib/guide.ts.
- GUIDE-3 아래에 [처음 안내 다시 보기](ONB 슬라이드)를 둔다.

## 10. 화면과 디자인
- 경로: / → 처음 온 브라우저는 시작 화면(§4.1 ACC-0), 로그인했거나 게스트를 고른 브라우저는 /saved로 리다이렉트 · /login · /signup · /forgot-password · /reset-password · /saved · /saved/[folder] · /trash · /alerts('뭐 사지?') · /cards · /settings · /guide(사용법, GUIDE). 담기 전용 화면은 없다(§7.1).
- 셸: 데스크톱 = 왼쪽 세로 내비(저장함·뭐 사지?·정리·설정 4개 + 사용법, 아이콘 + 글자, 배지, 흰 면, 맨 아래 '휴대폰에서도 담기' 카드 INS-1). 640px 이하 = 하단 탭바(사용법을 뺀 4개, safe-area 여백)와 화면 오른쪽 위 ? 버튼(GUIDE-1). 선택 표시는 진한 글자 + 굵기(데스크톱은 연회색 면). 저장함 화면에서는 하단 입력창이 탭바 바로 위에 떠 있다.
- M7 디자인 '쿨톤 쇼핑앱'(M5 '정갈한 편집숍'의 미색·테라코타가 AI 서비스처럼 보여서 바꿨다): 쿨 그레이 바탕 위 흰 면, 포인트는 블루 한 색. 선 대신 면으로 나누고 모서리는 10~14px(칩은 알약). 제목은 굵기 700까지, 자간 기본. 쇼핑앱처럼 촘촘한 2열 그리드. 문구는 짧고 건조하게(꾸밈용 쉼표·'AI'라는 말 없이). 워드마크는 포인트 색 심벌 + '위시핀'(§10.1 BRAND-1). 시스템 설정을 따라 다크 모드.
- 토큰(src/styles/tokens.css가 정본. 바꿔도 된다):
  라이트: --bg #F2F4F6 / --surface #FFFFFF / --thumb #E9ECEF / --text #191F28 / --sub #4E5968 / --muted #636E7B / --line #E5E8EB
  --primary #2F6FED / --primary-strong #2862D9(버튼 면) / --primary-text #2558C4(글자) / --primary-weak #EAF0FD / --buy #12805A / --drop #D92B3A(할인율) / --star = 포인트
  --radius-card 12px / --radius-btn 10px / --radius-input 10px / --radius-chip 999px / --radius-sheet 20px / --shadow none(떠 있는 입력창·토스트만 --shadow-raised). 다크 값은 @media (prefers-color-scheme: dark) 블록.
  폰트: Pretendard Variable만. 페이지 제목 24px(휴대폰 22px)·700. 숫자는 font-variant-numeric: tabular-nums
- 저장함 메인은 칩 줄 + 폴더 카드 그리드(§8.1 SAV-7, 정사각 모자이크), 폴더 화면은 칩 줄 + 상품 그리드 하나(SAV-1), 3:4 사진(휴대폰 2열, 데스크톱 4~5열). 하위 화면은 토큰 변수만 쓴다. 안드로이드 네이티브 화면(공유 진행 시트)은 scripts/androidTokens.ts가 만든 Colors/DarkColors·values-night를 쓴다.
- 접근성: 아이콘 버튼은 aria-label, 포커스 링, 터치 영역 44px 이상.

### 10.1 이름·로고 (BRAND, M14)
- BRAND-1 이름은 위시핀, 영문은 Wishpin. 코드는 src/lib/brand.ts의 APP_NAME·APP_NAME_EN, 안드로이드는 strings.xml의 app_name을 쓴다. 워드마크 = 포인트 색 심벌(장식) + '위시핀'. 사이드바·시작 화면·온보딩에 쓴다.
- BRAND-2 심벌 '꽂은 카드'(상품 카드에 꽂은 핀). 모양의 정본은 src/lib/brandMark.ts 하나다. 앱 아이콘 = --primary 바탕 + 흰 심벌(192·512·maskable 512·애플 180), 파비콘 = 바탕 없는 --primary 심벌(ico 16·32·48, svg). manifest 색은 tokens.css의 라이트 값과 같다. npm run gen:icons로 만든다.
- BRAND-3 안드로이드 런처(적응형·단색 테마)와 알림·진행 시트 아이콘도 같은 스크립트로 만든다. 어긋나면 테스트가 실패한다.

## 11. 테스트 (harness)
- vitest, TZ=UTC. npm test · typecheck · build 통과가 슬라이스 완료 조건.
- 이식 테스트: 분석기(HTML 파싱, 링크·스크린샷 가짜 모델, SSRF, robots, web_fetch 폴백, 썸네일), 일정 파서, 추천, pickSharedUrl, resolveShare, /share 스트리밍.
- repo 계약 테스트: 메모리 구현은 항상, Supabase 구현은 SUPABASE_TEST_URL이 있을 때만 같은 테스트를 돌린다.
- 새 테스트: 기기 분리(A 기기 상품을 B 기기로 조회·수정·삭제 불가), SAV·CARD·MB·TR·SCH·NOTI·CLN 각 ID, KST 경계, 분석 횟수 제한, /api/ingest 응답 형식.
- 슬라이스마다 docs/CHECKLIST.md에 배포 주소에서 손으로 확인할 항목을 더한다.

## 12. 슬라이스
- S0 뼈대 + 첫 배포: 스키마 전부, 기기 코드, 셸·토큰, /api/me, /settings 기본
- S1 담기 → 저장함: 분석기 이식, 저장함·카드와 하단 입력창(§7.1·§8.1·§8.2, 삭제는 휴지통으로 옮기기까지만), 썸네일, 횟수 제한
- S2 무조건 살 것 + 휴지통: §8.3의 MB-1·MB-2, §8.4 전부, SAV-2·SAV-3·SAV-6(M7에서 뺌)
- S3 알림 + 정리 카드: §8.3의 MB-3~MB-6, §8.5, §8.6, §8.7
- S4 휴대폰 공유 + 기기 연결: §7.2, §7.3, §4 이어 쓰기(MVP에서 삭제), §8.8, docs/IOS_SHORTCUT.md
- S5 다듬기 + 최종 확인: 360px·1280px 점검, 빈·로딩·오류 상태, 토큰 밖 색 정리, CHECKLIST 전체
- A0 안드로이드 골격 + 실기기 관문(G1): 앱 셸, sid 연동, 토큰 생성, 기기 읽기·스크린샷 감지 진단
- A1 기기에서 읽기 + 공유 받기: §14 PAGE, 서버 page·needs_page, 앱 공유 받기
- A2 스크린샷 감지: §14 SHOT, 브리지, 웹 설정 카드·앱 고르기
- A3 다듬기 + 배포: 릴리스 서명, "앱 받기" 카드, 문서·CHECKLIST
- A4 앱 입력창 기기 읽기 + 모든 상품 + 속도: PAGE-6, EXT-2, EXT-3, 기기 읽기 빨리 끝내기
- M1 임시 서비스명(지금은 위시핀, M14) + 설정 정리(SET-1, /link 삭제)
- M2 쇼핑 전반 분류표(EXT-2, §5) + 0003_mvp.sql
- M3 '뭐 사지?' + Haiku 일정 해석(SCH-1~5, NOTI-1) + 추천 일반화
- M4 첫 실행 온보딩(§8.9 ONB)
- M5 '정갈한 편집숍' 리디자인 + 다크 모드 + 저장함 선반 + 안드로이드 다크
- M6 SPEC·문서, 앱 0.3.0, main 배포, APK 릴리스
- M7 '쿨톤 쇼핑앱' 리디자인: 블루 토큰·면 구분, 저장함 칩 줄 + 그리드(SAV-1~4), 카드 ⋯ 메뉴(CARD-1·2·4·5·6), 문구 다듬기, 안드로이드 공유 시트
- M8 분류표 확장(§5) + 출처 coupang·naver(§6) + 0004_taxonomy_sources.sql, 규칙 분류기 보강(반려동물·유아·언더웨어 먼저, 아이스크림·컵라면·캡슐커피 오분류 수정), 분석 프롬프트 '<대분류> > 기타'
- M9 저장함 메인 폴더 그리드 + 모자이크 썸네일(SAV-1·3·7), 전체 상품은 /saved/all
- AUTH 이메일 계정(선택): §4.1 ACC-0~ACC-7(ACC-2 없음: 확인 메일을 쓰지 않는다), 0005_accounts, docs/AUTH.md
- M10 휴대폰 설치 안내: 사이드바 카드 + 단계 모달(§8.10 INS-1~8), 설정 카드 통합(SET-1), QR(uqr)
- M11 사용법 화면(/guide, §8.11 GUIDE-1~3) + 상품 카드 브랜드·이름·가격 링크(CARD-1)
- M12 링크 넣기·바꾸기(CARD-7, PATCH {url}) + 사용법 문구 다듬기
- M13 사용 지표(§8.12 LOG-1~9): 0006_events, POST /api/events, Vercel Web Analytics, docs/METRICS.md
- M14 서비스명 위시핀(Wishpin) + 아이콘·로고(§10.1 BRAND-1~3)
- M15 이메일 알림(§8.13 MAIL-1~9, §8.12 LOG-10~12): 0007_email_alerts, 하루 한 번 예약 실행(vercel.json), Gmail SMTP(nodemailer), docs/EMAIL.md
- M16 북극성 지표 '다시 꺼낸 상품 수'(LOG-13): 이벤트에 상품 번호, '뭐 사지?'·정리 카드 기록, 집계 SQL
- 스키마를 S0에서 다 만들어 두므로 S1 뒤의 S2·S3·S4는 브랜치를 나눠 동시에 해도 된다(셸·배지 파일만 조심).

## 13. 하지 않는 것
소셜 로그인, 푸시 알림(서버 푸시. 안드로이드 앱이 기기에서 띄우는 로컬 알림은 §14), 이메일 알림(§8.13) 말고 다른 예약 실행(크론), 텔레그램·카카오, 가격 자동 주기 갱신, 인터뷰 체크리스트 문서(별도 작업), 다국어, 기기 코드로 이어 쓰기(MVP에서 뺐다. 여러 기기는 §4.1 계정으로 쓴다).

## 14. 안드로이드 앱 (웹앱의 확장판)
- 구조: 하이브리드. 앱(android/, Kotlin)은 웹앱 화면을 WebView로 그대로 띄운다. 디자인 언어의 정본은 웹이고, UI를 바꾸려면 웹만 고친다. 네이티브는 웹으로 못 하는 기능(공유 받기, 기기에서 페이지 읽기, 스크린샷 감지, 권한)만 맡고 JS 브리지로 웹에 연다.
- 배포: APK 직접 배포(Play 스토어 아님). applicationId app.pulsescrap.android. 기준 기기 삼성 갤럭시. 서버 주소는 빌드 설정값(기본 https://thewishpin.vercel.app).
- NAT-1 앱 셸: 웹앱 /saved를 연다. 우리 origin 밖 링크(상품 원래 페이지 등)는 쇼핑 앱이나 브라우저로 연다. 첨부 버튼은 기기 파일 선택을 쓴다. UA 꼬리 ScrapAndroid/<버전>.
- NAT-2 같은 저장함: 기기 코드는 웹앱이 발급한 sid 쿠키다(§4, 방식 그대로). 앱은 WebView 쿠키 저장소의 sid를 네이티브 요청에 Cookie로 싣고 웹과 같은 API를 쓴다. 값은 로그·알림에 남기지 않는다.
- NAT-3 브리지: window.ScrapNative(addWebMessageListener, 우리 origin의 메인 프레임에만). 규약 정본은 src/domain/native.ts(zod)이고 앱의 BridgeRouter가 같은 모양을 지킨다. 요청 {id, method, params} → 응답 {id, ok: true, result} | {id, ok: false, error}. 메서드(bridgeVersion 1): getInfo, getPermissions, requestPermission({kind: media|usage|notifications}), getWatchSettings, setWatchSettings({enabled, mode: ask|auto, packages}), listApps(→ {apps: [{packageName, label, shopping, icon}]}), addLink({url} → {status: added, response: POST /api/products 응답} | {status: failed, message}, PAGE-6). 서버 렌더링은 UA 꼬리 "ScrapAndroid/<버전>"으로 앱인지 안다. 웹과 앱이 따로 배포되므로 하위 호환을 지키고, 모르는 메서드는 "지원하지 않는 기능이에요. 앱을 업데이트해 주세요."로 답한다.
- NAT-4 올리기 전 압축: 긴 변 2000px, JPEG 품질 0.85, 3.5MB 이하(§7.1과 같다).
- NAT-5 공유 받기: 다른 앱의 공유(글·이미지 1~5장)를 받아 투명 창의 진행 시트("담는 중이에요" / "상품 페이지를 읽는 중이에요")로 담는다. 링크는 글 → 제목 순서로 첫 http(s) 주소(웹 pickSharedUrl과 같다). 성공하면 "'상의' 폴더에 담았어요 · [보러 가기]"를 보여 주고 4초 뒤 닫는다. 작업 중에 닫으면 끝까지 진행하고 결과를 알림으로 알린다. 앱으로 돌아오면 화면을 새로 고친다.
- NAT-T1 네이티브 화면의 색·치수는 tokens.css에서 생성한 Tokens.kt·tokens_colors.xml만 쓴다(npm run gen:android-tokens, 어긋나면 테스트 실패). 폰트는 Pretendard 서브셋.
### 14.1 기기에서 읽기 (PAGE)
- PAGE-1 링크를 받으면 먼저 서버로 보낸다. 서버가 code needs_page로 답하면(횟수 안 씀) 앱이 기기에서 읽는다. 막히는 쇼핑몰 목록은 서버에만 둔다.
- PAGE-2 기기에서 읽은 페이지를 page로 보내면 서버는 그 HTML로 분석한다. 링크(url)는 사용자가 공유한 주소 그대로 저장한다. 중복·휴지통 복원(TR-5)과 횟수 제한은 링크와 같다.
- PAGE-3 기기 읽기는 지금 숨김 방식이다: "읽는 중" 시트 뒤에 투명한 WebView를 깔고 읽는다(보여 주는 방식은 PresentationMode 상수로 바꾼다). 최대 20초. JSON-LD Product와 가격이 보이면 바로 끝내고, 아니면 본문이 더 늘지 않을 때(최대 8초) 끝낸다. 사진은 받지 않는다(캡처할 때만). 서버 1차 요청과 동시에 WebView를 미리 만들어 둔다(쇼핑몰 주소는 needs_page 뒤에만 연다). 앱 열기(intent://, 앱 스킴)는 막고 intent의 브라우저 대체 주소는 따라간다. WebView 표시(UA의 wv, X-Requested-With)는 뺀다.
- PAGE-4 페이지에서 title·meta·JSON-LD·__NEXT_DATA__·본문 텍스트만 잘라 서버 parsePage가 읽는 HTML로 만든다. 상품 단서가 부족하면 보이는 화면을 캡처해 스크린샷으로 올린다.
- PAGE-5 쇼핑몰 페이지는 신뢰하지 않는 데이터다. 읽는 WebView에는 브리지·우리 쿠키 API를 붙이지 않는다.
- PAGE-6 앱 안 저장함 입력창에서도 기기에서 읽는다: 서버가 needs_page로 답하면 웹이 브리지 addLink로 넘기고, 앱은 서버 1차 요청 없이 바로 웹 화면 뒤의 숨은 WebView로 읽어 담는다(한 번에 하나). 그동안 팝업은 "상품 페이지를 읽는 중이에요". 브라우저나 addLink를 모르는 옛 앱이면 서버 문장만 보여 준다.
### 14.2 스크린샷 감지 (SHOT)
- SHOT-1 MediaStore 이미지 변경을 JobScheduler 콘텐츠 트리거로 감지한다(앱이 꺼져 있어도 깨어난다, 재부팅 뒤 다시 건다). 폴더(Screenshots)나 이름(Screenshot_, 스크린샷)으로 스크린샷만 고른다. 켠 시각 이전 것은 올리지 않는다.
- SHOT-2 찍은 순간 앞에 있던 앱은 사용 정보 접근(UsageStats)의 마지막 RESUMED 앱으로 판정한다. 시스템 UI·캡처 도구·런처·우리 앱은 뺀다.
- SHOT-3 사용 정보로 모르면 삼성 파일 이름 끝의 앱 이름으로 판정한다(모든 앱에 붙지는 않는다).
- SHOT-4 사용자가 설정에서 고른 앱의 스크린샷만 처리한다. 기본은 "올리기 전에 알림으로 묻기"(썸네일 + [담기] [무시]). "바로 올리기"를 고르면 묻지 않고 올리고 결과 알림에 [되돌리기](휴지통으로)를 단다. 결과는 담기 결과 알림으로 알린다.
- SHOT-5 설정은 웹 설정 화면의 "스크린샷 자동 담기" 카드에서 한다(앱 안에서만 보인다): 켜기, 방식, 권한 상태와 [허용하기], 앱 고르기(설치된 알려진 쇼핑 앱은 미리 체크). 웹(앱 밖)에서는 이 카드 대신 "안드로이드 앱 받기" 카드를 보여 준다(NEXT_PUBLIC_ANDROID_APK_URL, 비어 있으면 "준비 중이에요").
- 권한: 사진 전체 접근('일부만 허용'이면 새 스크린샷을 못 본다), 사용 정보 접근(설정 화면에서 켠다), 알림. 알려진 한계: 배터리 최적화가 강한 기기에서는 감지가 늦을 수 있다.
