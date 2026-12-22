import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { OnboardingDialog } from "@/components/Onboarding";
import { hasSeenOnboarding, markOnboardingSeen, onboardingSlides, shouldShowOnboarding } from "@/lib/onboarding";

function memoryStorage() {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
}

const render = (app: boolean, index = 0) =>
  renderToStaticMarkup(
    createElement(OnboardingDialog, { slides: onboardingSlides(app), index, onIndex: () => {}, onClose: () => {}, onEnableWatch: () => {} }),
  );

describe("§8.9 ONB 온보딩", () => {
  it("ONB-1 처음이면 보이고, 끝내면(건너뛰기 포함) 다시 뜨지 않는다. 저장소를 못 쓰면 띄우지 않는다", () => {
    const s = memoryStorage();
    expect(shouldShowOnboarding(s, "/saved")).toBe(true);
    markOnboardingSeen(s);
    expect(hasSeenOnboarding(s)).toBe(true);
    expect(shouldShowOnboarding(s, "/saved")).toBe(false);
    const broken = { getItem: () => { throw new Error("x"); }, setItem: () => {} };
    expect(shouldShowOnboarding(broken, "/saved")).toBe(false);
  });

  it("ONB-1·ACC-0 시작·로그인 화면에서는 띄우지 않고, 저장함에 들어가면 띄운다", () => {
    for (const p of ["/", "/login", "/signup", "/forgot-password", "/reset-password"]) {
      expect(shouldShowOnboarding(memoryStorage(), p)).toBe(false);
    }
    expect(shouldShowOnboarding(memoryStorage(), "/saved")).toBe(true);
  });

  it("ONB-1 공유 받는 화면(/share)에서는 띄우지 않는다", () => {
    expect(shouldShowOnboarding(memoryStorage(), "/share")).toBe(false);
    expect(shouldShowOnboarding(memoryStorage(), "/share/abc")).toBe(false);
  });

  it("ONB-2 웹은 4장(스크린샷 자동 담기 없음), 앱은 5장이고 그 장에 [지금 켜기]·[나중에]", () => {
    const web = onboardingSlides(false);
    const app = onboardingSlides(true);
    expect(web.map((x) => x.id)).toEqual(["intro", "add", "menus", "start"]);
    expect(app.map((x) => x.id)).toEqual(["intro", "add", "menus", "watch", "start"]);
    const watch = render(true, 3);
    expect(watch).toContain("지금 켜기");
    expect(watch).toContain("나중에");
    expect(render(false, 1)).toContain("단축어");
    expect(render(true, 1)).toContain("[공유]");
  });

  it("ONB-3 대화상자: role=dialog·aria-modal, 건너뛰기는 항상, 마지막 장은 [시작하기], 점 표시", () => {
    const first = render(false, 0);
    expect(first).toMatch(/role="dialog"/);
    expect(first).toMatch(/aria-modal="true"/);
    expect(first).toContain("건너뛰기");
    expect(first).toContain("다음");
    expect(first.match(/class="onb__dot( |")/g)?.length).toBe(4);
    const last = render(false, 3);
    expect(last).toContain("시작하기");
    expect(last).toContain("건너뛰기");
  });

  it("ONB-3 메뉴 장은 네 메뉴를 설명한다", () => {
    const html = render(false, 2);
    for (const m of ["저장함", "뭐 사지?", "정리", "설정"]) expect(html).toContain(m);
  });
});
