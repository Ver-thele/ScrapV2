/**
 * SPEC §8.10 INS 휴대폰 설치 안내. 사이드바 카드·설정 카드가 여는 단계 모달의 내용과 주소 규칙.
 * 화면 없이 테스트할 수 있게 데이터와 순수 함수만 둔다. 앱 이름은 android app_name과 같아야 한다.
 */
import { APP_NAME } from "@/lib/brand";

export type InstallPlatform = "android" | "ios";

export type InstallArt =
  | "android-get"
  | "android-download"
  | "android-source"
  | "android-protect"
  | "android-share"
  | "android-watch"
  | "android-usage"
  | "ios-open"
  | "ios-add"
  | "ios-paste"
  | "ios-allow"
  | "ios-done"
  | "chrome-open"
  | "chrome-menu"
  | "chrome-share";

export type InstallStep = {
  id: string;
  title: string;
  /** PC에서 볼 때 문장 */
  body: string;
  /** 휴대폰에서 볼 때 문장(없으면 body) */
  phoneBody?: string;
  /** 작은 글씨 보충 */
  tip?: string;
  /** 권한 단계처럼 안 해도 되는 단계 */
  optional?: boolean;
  art: InstallArt;
  /** 이 단계에 붙는 동작: 첫 장(PC는 QR, 휴대폰은 APK 받기) · 단축어 추가 버튼(휴대폰만) */
  action?: "start" | "add-shortcut";
};

export const ANDROID_STEPS: readonly InstallStep[] = [
  {
    id: "get",
    title: "앱 받기",
    body: "휴대폰 카메라로 QR을 찍으면 휴대폰에서 이 안내가 열려요. 거기서 [APK 받기]를 눌러요.",
    phoneBody: "[APK 받기]를 누르면 설치 파일을 받아요.",
    art: "android-get",
    action: "start",
  },
  {
    id: "download",
    title: "다운로드 확인",
    body: "크롬이 “유해할 수 있는 파일”이라고 물으면 [다운로드]를 눌러요. 다 받으면 [열기]를 눌러요.",
    tip: "알림창이나 ‘내 파일 > 다운로드’에서도 열 수 있어요.",
    art: "android-download",
  },
  {
    id: "source",
    title: "출처 허용",
    body: "“알 수 없는 앱 설치” 창이 뜨면 [설정]을 누르고 ‘이 출처 허용’을 켠 뒤 뒤로 가요.",
    tip: "한 번만 하면 돼요. 다음 업데이트부터는 묻지 않아요.",
    art: "android-source",
  },
  {
    id: "install",
    title: "설치",
    body: "[설치]를 눌러요. Play 프로텍트 창이 뜨면 ‘세부정보 더보기’ → ‘무시하고 설치’를 눌러요.",
    tip: "스토어 밖에서 받은 앱이라 뜨는 확인 창이에요.",
    art: "android-protect",
  },
  {
    id: "share",
    title: "공유로 담기",
    body: `쇼핑 앱에서 상품을 열고 공유 → “${APP_NAME}”을 고르면 저장함에 들어와요. 쿠팡·네이버 상품도 담겨요.`,
    tip: "여기까지면 링크 담기는 끝이에요.",
    art: "android-share",
  },
  {
    id: "watch",
    title: "스크린샷 자동 담기",
    body: "앱 설정 → ‘스크린샷 자동 담기’를 켜요. 사진 접근은 ‘모두 허용’, 알림은 ‘허용’을 눌러요.",
    tip: "‘일부만 허용’이면 새 스크린샷을 못 봐요.",
    optional: true,
    art: "android-watch",
  },
  {
    id: "usage",
    title: "사용 정보 접근",
    body: `‘사용 정보 접근’의 [허용하기]를 누르고 목록에서 “${APP_NAME}”을 찾아 켠 뒤 뒤로 가요. 마지막으로 [앱 고르기]에서 쇼핑 앱을 골라요.`,
    tip: "어느 앱에서 찍었는지 알 때만 써요. 고른 앱의 스크린샷만 담아요.",
    optional: true,
    art: "android-usage",
  },
];

export const IOS_STEPS: readonly InstallStep[] = [
  {
    id: "open",
    title: "아이폰에서 열기",
    body: "아이폰 카메라로 QR을 찍고 사파리에서 열어요. 이 안내가 아이폰에서 이어져요.",
    phoneBody: "아이폰에서 보고 있어요. [다음]을 눌러요.",
    art: "ios-open",
    action: "start",
  },
  {
    id: "add",
    title: "단축어 추가",
    body: "아이폰에서 [단축어 추가하기]를 누르면 기기 코드를 복사하고 단축어 화면을 열어요.",
    phoneBody: "아래 버튼을 누르면 기기 코드를 복사하고 단축어 화면을 열어요.",
    tip: "추가가 안 되면 설정 → 단축어 → ‘신뢰할 수 없는 단축어 허용’을 켜요.",
    art: "ios-add",
    action: "add-shortcut",
  },
  {
    id: "paste",
    title: "코드 붙여넣기",
    body: "코드를 묻는 칸을 길게 눌러 붙여넣고 [단축어 추가]를 눌러요.",
    tip: "기기 코드는 내 저장함 열쇠예요. 다른 사람에게 보내지 마세요.",
    art: "ios-paste",
  },
  {
    id: "allow",
    title: "처음 한 번 허용",
    body: "쇼핑 앱이나 사파리에서 공유 → “찜에 담기”를 눌러요. 처음에 보내도 되는지 물으면 ‘항상 허용’을 눌러요.",
    art: "ios-allow",
  },
  {
    id: "done",
    title: "담기 확인",
    body: "알림에 “담았어요: 상품명”이 뜨면 저장함에 들어온 거예요. 스크린샷도 사진 앱에서 공유 → “찜에 담기”로 담아요.",
    art: "ios-done",
  },
];

/** INS-7 앱 없이 쓰기: 크롬 웹앱 설치. 쿠팡·네이버와 스크린샷 자동 담기는 안 된다. */
export const CHROME_STEPS: readonly InstallStep[] = [
  {
    id: "chrome-open",
    title: "크롬으로 열기",
    body: "휴대폰 크롬으로 이 주소를 열어요.",
    tip: "삼성 인터넷으로 설치하면 공유 목록에 안 떠요.",
    art: "chrome-open",
  },
  {
    id: "chrome-install",
    title: "앱 설치",
    body: "오른쪽 위 ⋮ 메뉴 → ‘앱 설치’(또는 ‘홈 화면에 추가’)를 눌러요.",
    art: "chrome-menu",
  },
  {
    id: "chrome-share",
    title: "공유로 담기",
    body: `쇼핑 앱에서 공유 → “${APP_NAME}”을 골라요.`,
    tip: "쿠팡·네이버 상품과 스크린샷 자동 담기는 앱에서만 돼요.",
    art: "chrome-share",
  },
];

export function stepsFor(platform: InstallPlatform, chrome = false): readonly InstallStep[] {
  if (chrome) return CHROME_STEPS;
  return platform === "android" ? ANDROID_STEPS : IOS_STEPS;
}

/** INS-6 첫 장의 저장함 안내. 게스트는 기기(브라우저·앱)마다 저장함이 따로고, 같은 계정으로 로그인하면 합쳐진다(§4.1). */
export function storageNote(platform: InstallPlatform, phone: boolean): string | null {
  if (!phone) return "휴대폰에는 새 저장함이 생겨요. 같은 계정으로 로그인하면 PC와 같은 저장함을 써요.";
  // 아이폰 단축어는 지금 이 사파리의 기기 코드로 보낸다(같은 저장함)
  return platform === "android" ? "앱에는 새 저장함이 생겨요. 같은 계정으로 로그인하면 같은 저장함을 써요." : null;
}

export const INSTALL_PARAM = "install";

/** INS-4 주소의 ?install=android|ios. 다른 값은 무시한다. */
export function parseInstallParam(search: string): InstallPlatform | null {
  const v = new URLSearchParams(search).get(INSTALL_PARAM);
  return v === "android" || v === "ios" ? v : null;
}

let firstSearch: string | undefined;
/**
 * INS-4 페이지를 처음 연 순간의 location.search(브라우저에서만 부른다). Provider가 주소에서 install을 지운 뒤에도
 * 온보딩이 같은 값을 보도록 처음 읽은 값을 기억한다(개발 모드 Strict Mode는 effect를 두 번 돌린다).
 */
export function initialSearch(): string {
  firstSearch ??= window.location.search;
  return firstSearch;
}

/** INS-4 모달을 연 뒤 주소창에서 install만 지운 경로(history.replaceState용). */
export function withoutInstallParam(href: string): string {
  const u = new URL(href);
  u.searchParams.delete(INSTALL_PARAM);
  return `${u.pathname}${u.search}${u.hash}`;
}

/** INS-5 PC 모달의 QR 대상. 휴대폰에서 열면 같은 안내가 자동으로 열린다. */
export function installTargetUrl(origin: string, platform: InstallPlatform): string {
  return `${origin}/saved?${INSTALL_PARAM}=${platform}`;
}

/** INS-5 휴대폰인지(QR 대신 바로 받기 버튼). 데스크톱 모드 아이패드는 터치 지점 수로 가른다. */
export function isPhoneUserAgent(ua: string, maxTouchPoints: number): boolean {
  if (/Android|iPhone|iPad|iPod/.test(ua)) return true;
  return ua.includes("Macintosh") && maxTouchPoints > 1;
}
