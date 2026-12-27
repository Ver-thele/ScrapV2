import { APP_NAME } from "@/lib/brand";
import { parseInstallParam } from "@/lib/installGuide";

/**
 * ONB 온보딩 상태. 기기(브라우저) 저장소에 "봤음"을 남긴다(DB 없음). 앱 WebView와 웹 브라우저는 각자 한 번씩 본다.
 * 설정의 '사용법 다시 보기'는 이벤트로 온보딩을 다시 연다.
 */
export const ONBOARDING_KEY = "onboarding:v1";
export const ONBOARDING_OPEN_EVENT = "onboarding:open";

type Storage = Pick<globalThis.Storage, "getItem" | "setItem">;

export function hasSeenOnboarding(storage: Storage | null): boolean {
  try {
    return storage?.getItem(ONBOARDING_KEY) === "done";
  } catch {
    // 저장소를 못 쓰는 브라우저(사생활 모드 등)는 매번 띄우지 않는다
    return true;
  }
}

export function markOnboardingSeen(storage: Storage | null): void {
  try {
    storage?.setItem(ONBOARDING_KEY, "done");
  } catch {
    /* 무시 */
  }
}

export function openOnboarding(): void {
  window.dispatchEvent(new Event(ONBOARDING_OPEN_EVENT));
}

/** §4.1 시작 화면·로그인 화면. 온보딩은 저장함에 들어간 뒤에 띄운다. */
const AUTH_PATHS = ["/", "/login", "/signup", "/forgot-password", "/reset-password"];

/**
 * 처음 열 때 띄울지. 공유 받는 화면(/share)은 담기 흐름이라, 시작·로그인 화면(§4.1)은 들어가기 전이라 띄우지 않는다.
 * 설치 안내 링크(?install=, INS-4)로 연 화면은 설치 안내가 먼저라 이번에는 띄우지 않는다(봤음으로 남기지 않아 다음에 뜬다).
 */
export function shouldShowOnboarding(storage: Storage | null, pathname: string, search = ""): boolean {
  if (pathname === "/share" || pathname.startsWith("/share/")) return false;
  if (AUTH_PATHS.includes(pathname)) return false;
  // §8.13 알림 메일에서 온 화면은 상품을 보거나 알림을 끄러 온 것이라 막지 않는다
  if (pathname === "/mail" || pathname.startsWith("/mail/")) return false;
  if (parseInstallParam(search)) return false;
  return !hasSeenOnboarding(storage);
}

export type OnboardingSlide = {
  id: "intro" | "add" | "menus" | "watch" | "start";
  title: string;
  body?: string;
  /** 굵은 이름 + 설명 줄 */
  items?: { label: string; text: string }[];
};

/** ONB-2 슬라이드. 앱(WebView)이면 담는 법이 다르고, 스크린샷 자동 담기 장이 하나 더 있다. 문구는 humanize-korean으로 다듬었다. */
export function onboardingSlides(app: boolean): OnboardingSlide[] {
  const slides: OnboardingSlide[] = [
    { id: "intro", title: COPY.introTitle, body: COPY.introBody },
    { id: "add", title: COPY.addTitle, items: app ? COPY.addApp : COPY.addWeb },
    { id: "menus", title: COPY.menusTitle, items: COPY.menus },
  ];
  if (app) slides.push({ id: "watch", title: COPY.watchTitle, body: COPY.watchBody });
  slides.push({ id: "start", title: COPY.startTitle });
  return slides;
}

const COPY = {
  introTitle: "찜한 상품을 한곳에 모아요",
  introBody: "링크나 스크린샷을 넣으면 이름과 가격, 할인 정보가 채워져요. 살지 말지는 나중에 정해도 돼요.",
  addTitle: "담는 방법",
  addWeb: [
    { label: "링크", text: "화면 아래 입력창에 쇼핑몰 주소를 붙여 넣으세요." },
    { label: "스크린샷", text: "클립 버튼으로 고르거나 끌어다 놓거나 붙여 넣으면 돼요." },
    { label: "아이폰", text: "설정에 있는 단축어를 추가하면 공유 버튼 한 번으로 담을 수 있어요." },
  ],
  addApp: [
    { label: "공유", text: `쇼핑 앱에서 [공유]를 누르고 ${APP_NAME}을 고르면 바로 담겨요.` },
    { label: "입력창", text: "화면 아래에 링크를 붙여 넣거나 스크린샷을 골라도 돼요." },
  ],
  menusTitle: "메뉴는 네 개예요",
  menus: [
    { label: "저장함", text: "담은 상품을 종류별로 골라 봐요." },
    { label: "뭐 사지?", text: "일정을 적으면 그날 필요한 상품을 골라 줘요. 별표한 상품의 할인 소식도 여기서 봐요." },
    { label: "정리", text: "할인이 곧 끝나는 상품을 한 장씩 넘기며 살지 말지 정해요." },
    { label: "설정", text: "앱 받기, 아이폰 단축어, 휴지통이 있어요." },
  ],
  watchTitle: "스크린샷도 자동으로 담을 수 있어요",
  watchBody: "쇼핑하다 스크린샷을 찍으면 담을지 바로 물어봐요. 지금 켜 둘까요?",
  startTitle: "첫 상품을 담아 보세요",
};
