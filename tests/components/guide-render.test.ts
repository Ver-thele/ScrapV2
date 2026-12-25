import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { GuideView } from "@/components/GuideView";
import { HelpLink } from "@/components/HelpLink";
import { NAV_ITEMS } from "@/components/NavLinks";
import { guideSteps } from "@/lib/guide";

/** §8.11 GUIDE 사용법 화면(/guide)과 들어가는 길. */

describe("§8.11 GUIDE 사용법", () => {
  it("GUIDE-1 사이드바에 '사용법' 메뉴가 /guide로 가고, 휴대폰 탭바에서는 숨긴다(탭바는 4칸 그대로)", () => {
    const guide = NAV_ITEMS.find((i) => i.href === "/guide");
    expect(guide?.label).toBe("사용법");
    expect(guide?.desktopOnly).toBe(true);
    expect(NAV_ITEMS.filter((i) => !i.desktopOnly).map((i) => i.label)).toEqual(["저장함", "뭐 사지?", "정리", "설정"]);
  });

  it("GUIDE-1 휴대폰 화면 위 ? 버튼은 /guide로 가고 이름이 '사용법'이다", () => {
    const html = renderToStaticMarkup(createElement(HelpLink));
    expect(html).toContain('href="/guide"');
    expect(html).toContain('aria-label="사용법"');
  });

  it("GUIDE-2 단계는 담기 → 저장함 → 쇼핑몰로 가기 → 무조건 살 것 → 결정 → 뭐 사지? → 정리 → 휴지통 순서다", () => {
    const ids = guideSteps(false).map((s) => s.id);
    expect(ids).toEqual(["add", "saved", "open", "mustbuy", "decide", "alerts", "cards", "trash"]);
  });

  it("GUIDE-2 담는 법은 웹(입력창·스크린샷·아이폰 단축어)과 앱([공유])이 다르다", () => {
    const web = renderToStaticMarkup(createElement(GuideView, { steps: guideSteps(false) }));
    const app = renderToStaticMarkup(createElement(GuideView, { steps: guideSteps(true) }));
    expect(web).toContain("단축어");
    expect(app).toContain("[공유]");
    expect(app).not.toContain("단축어");
  });

  it("GUIDE-2 단계에 번호가 붙고, 상품 사진·이름을 누르면 쇼핑몰로 간다는 안내가 있다", () => {
    const html = renderToStaticMarkup(createElement(GuideView, { steps: guideSteps(false) }));
    expect(html).toMatch(/<ol class="guide"/);
    expect(html.match(/class="guide__step"/g)?.length).toBe(8);
    expect(html).toContain("쇼핑몰");
  });

  it("GUIDE-3 첫 실행 안내를 다시 여는 버튼이 있다", () => {
    const html = renderToStaticMarkup(createElement(GuideView, { steps: guideSteps(false) }));
    expect(html).toContain("처음 안내 다시 보기");
  });
});
