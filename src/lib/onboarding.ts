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
