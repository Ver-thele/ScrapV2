import { describe, expect, it } from "vitest";
import {
  ANDROID_STEPS,
  CHROME_STEPS,
  IOS_STEPS,
  installTargetUrl,
  isPhoneUserAgent,
  parseInstallParam,
  storageNote,
  withoutInstallParam,
} from "@/lib/installGuide";
import { shouldShowOnboarding } from "@/lib/onboarding";

describe("§8.10 INS 휴대폰 설치 안내: 단계 데이터", () => {
  it("INS-2 안드로이드는 앱 받기 → 다운로드 → 출처 허용 → 설치 → 공유 → (선택) 스크린샷 → (선택) 사용 정보 순서 7단계", () => {
    expect(ANDROID_STEPS.map((s) => s.id)).toEqual(["get", "download", "source", "install", "share", "watch", "usage"]);
    expect(ANDROID_STEPS.filter((s) => s.optional).map((s) => s.id)).toEqual(["watch", "usage"]);
    const text = ANDROID_STEPS.map((s) => `${s.title} ${s.body} ${s.tip ?? ""}`).join(" ");
    for (const word of ["이 출처 허용", "무시하고 설치", "Team 2 MVP", "모두 허용", "사용 정보 접근", "알림"]) expect(text).toContain(word);
  });

  it("INS-3 아이폰은 열기 → 단축어 추가 → 코드 붙여넣기 → 항상 허용 → 결과 5단계", () => {
    expect(IOS_STEPS.map((s) => s.id)).toEqual(["open", "add", "paste", "allow", "done"]);
    expect(IOS_STEPS.some((s) => s.optional)).toBe(false);
    const text = IOS_STEPS.map((s) => `${s.title} ${s.body} ${s.tip ?? ""}`).join(" ");
    for (const word of ["찜에 담기", "항상 허용", "담았어요"]) expect(text).toContain(word);
  });

  it("INS-7 크롬 웹앱 설치 3단계, 삼성 인터넷 주의 포함", () => {
    expect(CHROME_STEPS).toHaveLength(3);
    const text = CHROME_STEPS.map((s) => `${s.title} ${s.body} ${s.tip ?? ""}`).join(" ");
    expect(text).toContain("크롬");
    expect(text).toContain("앱 설치");
    expect(text).toContain("삼성 인터넷");
  });

  it("INS-6 저장함 안내: 새 저장함이 생기고 같은 계정으로 로그인하면 합쳐진다. 아이폰 휴대폰은 없음", () => {
    expect(storageNote("android", false)).toContain("같은 계정으로 로그인하면 PC와 같은 저장함");
    expect(storageNote("ios", false)).toContain("같은 계정으로 로그인하면 PC와 같은 저장함");
    expect(storageNote("android", true)).toContain("앱에는 새 저장함");
    expect(storageNote("ios", true)).toBeNull();
  });
});

describe("§8.10 INS 설치 안내 링크(QR)", () => {
  it("INS-4 ?install=android|ios만 읽고 다른 값은 무시한다", () => {
    expect(parseInstallParam("?install=android")).toBe("android");
    expect(parseInstallParam("?x=1&install=ios")).toBe("ios");
    expect(parseInstallParam("?install=windows")).toBeNull();
    expect(parseInstallParam("")).toBeNull();
  });

  it("INS-4 연 뒤에는 install 파라미터만 지운 주소로 바꾼다", () => {
    expect(withoutInstallParam("https://a.app/saved?install=ios")).toBe("/saved");
    expect(withoutInstallParam("https://a.app/saved?x=1&install=android#top")).toBe("/saved?x=1#top");
  });

  it("INS-5 QR 대상 주소는 <origin>/saved?install=<기기>", () => {
    expect(installTargetUrl("https://scrap-v2-seven.vercel.app", "android")).toBe(
      "https://scrap-v2-seven.vercel.app/saved?install=android",
    );
    expect(installTargetUrl("http://localhost:3000", "ios")).toBe("http://localhost:3000/saved?install=ios");
  });

  it("INS-5 휴대폰 판단: 안드로이드·아이폰·아이패드(데스크톱 모드 포함)는 휴대폰, PC 브라우저는 아님", () => {
    expect(isPhoneUserAgent("Mozilla/5.0 (Linux; Android 16) Chrome/131 Mobile Safari/537.36", 5)).toBe(true);
    expect(isPhoneUserAgent("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)", 5)).toBe(true);
    expect(isPhoneUserAgent("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605.1.15", 5)).toBe(true);
    expect(isPhoneUserAgent("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605.1.15", 0)).toBe(false);
    expect(isPhoneUserAgent("Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131 Safari/537.36", 0)).toBe(false);
  });

  it("INS-4 설치 안내 링크로 연 첫 화면에서는 온보딩을 띄우지 않는다(설치 안내가 먼저)", () => {
    const empty = { getItem: () => null, setItem: () => {} };
    expect(shouldShowOnboarding(empty, "/saved", "?install=ios")).toBe(false);
    expect(shouldShowOnboarding(empty, "/saved", "")).toBe(true);
  });
});
