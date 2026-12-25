import { randomUUID } from "node:crypto";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { InstallGuideDialog, type InstallGuideDialogProps } from "@/components/install/InstallGuideDialog";
import { ANDROID_STEPS, IOS_STEPS } from "@/lib/installGuide";

const CODE = randomUUID();
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: (name: string) => (name === "sid" ? { name, value: CODE } : undefined) }),
  headers: async () => new Headers({ "user-agent": "Mozilla/5.0 (Windows NT 10.0) Chrome/131" }),
}));

beforeEach(() => {
  vi.stubEnv("STORE", "memory");
  vi.stubEnv("ANTHROPIC_API_KEY", "");
  vi.stubEnv("EXTRACTOR", "");
});

const base: InstallGuideDialogProps = {
  platform: "android",
  index: 0,
  chrome: false,
  phone: false,
  origin: "https://scrap.test",
  apkUrl: "https://example.com/scrap.apk",
  shortcutUrl: "https://www.icloud.com/shortcuts/0123456789abcdef0123456789abcdef",
  onIndex: () => {},
  onChrome: () => {},
  onClose: () => {},
};
const render = (p: Partial<InstallGuideDialogProps> = {}) => renderToStaticMarkup(createElement(InstallGuideDialog, { ...base, ...p }));

describe("§8.10 INS 사이드바 카드", () => {
  it("INS-1 데스크톱 사이드바 아래에 '휴대폰에서도 담기' 카드와 [안드로이드]·[아이폰] 버튼", async () => {
    const { AppShell } = await import("@/components/AppShell");
    const html = renderToStaticMarkup(createElement(AppShell, null, "본문"));
    const nav = html.slice(html.indexOf("<nav"), html.indexOf("</nav>"));
    expect(nav).toContain("휴대폰에서도 담기");
    expect(nav).toContain(">안드로이드<");
    expect(nav).toContain(">아이폰<");
  });

  it("INS-1 안드로이드 앱 안이면 카드가 없다", async () => {
    const { AppShell } = await import("@/components/AppShell");
    const html = renderToStaticMarkup(createElement(AppShell, { inApp: true, children: "본문" }));
    expect(html).not.toContain("휴대폰에서도 담기");
  });
});

describe("§8.10 INS 설치 안내 모달", () => {
  it("INS-2 단계 표시는 'n/7'이고 마지막 장에는 [다음] 대신 [완료]", () => {
    expect(render()).toContain(`1/${ANDROID_STEPS.length}`);
    const last = render({ index: ANDROID_STEPS.length - 1 });
    expect(last).toContain("완료");
    expect(last).toContain("선택");
  });

  it("INS-5 PC 첫 장은 QR(대상 주소 /saved?install=android), 휴대폰 첫 장은 [APK 받기] 링크", () => {
    const pc = render();
    expect(pc).toContain("<svg");
    expect(pc).toContain('aria-label="QR 코드: https://scrap.test/saved?install=android"');
    expect(pc).not.toContain('href="https://example.com/scrap.apk"');
    const phone = render({ phone: true });
    expect(phone).toContain('href="https://example.com/scrap.apk"');
    expect(phone).toContain("APK 받기");
    expect(phone).not.toContain("QR 코드");
  });

  it("INS-5 아이폰 PC 첫 장은 /saved?install=ios QR, 휴대폰 둘째 장은 [단축어 추가하기]", () => {
    expect(render({ platform: "ios" })).toContain("https://scrap.test/saved?install=ios");
    const add = render({ platform: "ios", phone: true, index: IOS_STEPS.findIndex((s) => s.id === "add") });
    expect(add).toMatch(/<button[^>]*>단축어 추가하기<\/button>/);
  });

  it("INS-5 APK·단축어 주소가 없으면 '준비 중이에요'", () => {
    expect(render({ phone: true, apkUrl: null })).toContain("준비 중이에요");
    const add = render({ platform: "ios", phone: true, shortcutUrl: null, index: 1 });
    expect(add).toContain("준비 중이에요");
    expect(add).not.toMatch(/<button[^>]*>단축어 추가하기<\/button>/);
  });

  it("INS-6 첫 장에 저장함 분리 안내", () => {
    expect(render()).toContain("같은 계정으로 로그인하면");
    expect(render({ platform: "ios" })).toContain("같은 계정으로 로그인하면");
  });

  it("INS-7 안드로이드 첫 장에 '크롬에서 앱 설치' 링크, 누르면 크롬 3단계", () => {
    expect(render()).toContain("크롬에서 앱 설치");
    expect(render({ platform: "ios" })).not.toContain("크롬에서 앱 설치");
    const chrome = render({ chrome: true });
    expect(chrome).toContain("삼성 인터넷");
    expect(chrome).toContain("앱 설치");
  });

  it("INS-8 모달 어디에도 기기 코드 글자가 없다", () => {
    for (const platform of ["android", "ios"] as const)
      for (let i = 0; i < 7; i++) expect(render({ platform, index: i, phone: true })).not.toContain(CODE);
  });
});
