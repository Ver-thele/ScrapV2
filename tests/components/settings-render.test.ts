import { randomUUID } from "node:crypto";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const CODE = randomUUID();
let userAgent = "Mozilla/5.0 (Linux; Android 16) Chrome/131 Mobile Safari/537.36";
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: (name: string) => (name === "sid" ? { name, value: CODE } : undefined) }),
  headers: async () => new Headers({ "user-agent": userAgent }),
}));

beforeEach(() => {
  userAgent = "Mozilla/5.0 (Linux; Android 16) Chrome/131 Mobile Safari/537.36";
  vi.stubEnv("NEXT_PUBLIC_ANDROID_APK_URL", "");
  vi.stubEnv("STORE", "memory");
  vi.stubEnv("ANTHROPIC_API_KEY", "");
  vi.stubEnv("EXTRACTOR", "");
  vi.stubEnv("NEXT_PUBLIC_IOS_SHORTCUT_URL", "");
});

async function settingsHtml() {
  const { default: SettingsPage } = await import("@/app/settings/page");
  return renderToStaticMarkup(await SettingsPage());
}

describe("§8.8 SET-1 설정 화면", () => {
  it("SET-1 내 기기 코드를 보여 주고 복사 버튼이 있다", async () => {
    const html = await settingsHtml();
    expect(html).toContain(CODE);
    expect(html).toContain("내 기기 코드");
    expect(html).toContain("복사");
  });

  it("SET-1 다른 기기에서 이어 쓰기: 링크 복사 버튼과 코드 입력칸", async () => {
    const html = await settingsHtml();
    expect(html).toContain("이어 쓰기 링크 복사");
    expect(html).toContain("다른 기기의 코드 붙여넣기");
    // 링크는 누를 때 브라우저 주소로 만든다: 서버가 만든 HTML에는 /link#코드가 없다
    expect(html).not.toContain("/link#");
  });

  it("SET-1·§7.3 아이폰 단축어 카드: env가 비어 있으면 '준비 중이에요', 받기 버튼 없음", async () => {
    const html = await settingsHtml();
    expect(html).toContain("아이폰 단축어");
    expect(html).toContain("준비 중이에요");
    expect(html).not.toContain("단축어 받기");
    expect(html).toContain("방금 복사한 코드를 붙여넣으세요");
    expect(html).toContain("찜에 담기");
  });

  it("§7.3 NEXT_PUBLIC_IOS_SHORTCUT_URL이 있으면 iCloud 링크로 가는 '단축어 받기' 버튼", async () => {
    vi.stubEnv("NEXT_PUBLIC_IOS_SHORTCUT_URL", "https://www.icloud.com/shortcuts/abc123");
    const html = await settingsHtml();
    expect(html).toContain('href="https://www.icloud.com/shortcuts/abc123"');
    expect(html).toContain("단축어 받기");
    const ios = html.slice(html.indexOf('id="ios-title"'), html.indexOf("</section>", html.indexOf('id="ios-title"')));
    expect(ios).not.toContain("준비 중이에요");
  });

  it("SET-1 안드로이드 설치 안내: 크롬 → 앱 설치, 삼성 인터넷은 공유 목록에 안 뜸", async () => {
    const html = await settingsHtml();
    expect(html).toContain("크롬");
    expect(html).toContain("앱 설치");
    expect(html).toContain("삼성 인터넷");
  });

  it("SET-1 데모 모드 여부와 휴지통 바로가기", async () => {
    const html = await settingsHtml();
    expect(html).toContain("데모 모드");
    expect(html).toContain('href="/trash"');
  });

  it("SET-1 실제 분석 모드면 '실제 분석'", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "k");
    expect(await settingsHtml()).toContain("실제 분석");
  });
});

describe("서버 컴포넌트 경계", () => {
  it("설정 페이지가 만든 요소 트리에는 함수 props가 없다(서버→클라이언트로 함수를 못 넘긴다)", async () => {
    const { default: SettingsPage } = await import("@/app/settings/page");
    const bad: string[] = [];
    const walk = (node: unknown, path: string) => {
      if (Array.isArray(node)) return node.forEach((n, i) => walk(n, `${path}[${i}]`));
      if (!node || typeof node !== "object" || !("props" in node)) return;
      const { type, props } = node as { type: unknown; props: Record<string, unknown> };
      const name = typeof type === "string" ? type : ((type as { name?: string }).name ?? "?");
      for (const [k, v] of Object.entries(props)) {
        if (k === "children") walk(v, `${path}>${name}`);
        else if (typeof v === "function") bad.push(`${name}.${k}`);
      }
    };
    walk(await SettingsPage(), "Settings");
    expect(bad).toEqual([]);
  });
});

describe("§4 기기 코드는 설정 밖에서 보이지 않는다", () => {
  it("/link 화면은 코드를 그리지 않는다", async () => {
    const { default: LinkPage } = await import("@/app/link/page");
    const html = renderToStaticMarkup(createElement(LinkPage));
    expect(html).not.toContain(CODE);
  });

  it("셸·내비에는 코드가 없다", async () => {
    const { AppShell } = await import("@/components/AppShell");
    const html = renderToStaticMarkup(createElement(AppShell, null, "본문"));
    expect(html).not.toContain(CODE);
  });
});

describe("§14 설정 화면: 안드로이드 앱 안과 웹", () => {
  it("SHOT-5 앱 안(UA ScrapAndroid)이면 PWA 설치 안내 대신 '스크린샷 자동 담기' 카드", async () => {
    userAgent = "Mozilla/5.0 (Linux; Android 16; wv) Chrome/131 Mobile Safari/537.36 ScrapAndroid/0.1.0";
    const html = await settingsHtml();
    expect(html).toContain("스크린샷 자동 담기");
    expect(html).not.toContain("안드로이드 설치 안내");
    expect(html).not.toContain("안드로이드 앱 받기");
  });

  it("SHOT-5 웹에서는 스크린샷 카드가 없고, '안드로이드 앱 받기' 카드는 env가 비면 '준비 중이에요'", async () => {
    const html = await settingsHtml();
    expect(html).not.toContain("스크린샷 자동 담기");
    expect(html).toContain("안드로이드 앱 받기");
    expect(html).toContain("안드로이드 설치 안내");
  });

  it("SHOT-5 NEXT_PUBLIC_ANDROID_APK_URL이 있으면 '앱 받기' 버튼", async () => {
    vi.stubEnv("NEXT_PUBLIC_ANDROID_APK_URL", "https://example.com/scrap.apk");
    const html = await settingsHtml();
    expect(html).toContain('href="https://example.com/scrap.apk"');
  });
});
