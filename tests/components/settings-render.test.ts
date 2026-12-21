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
  it("SET-1 '내 기기 코드'·'다른 기기에서 이어 쓰기'·'분석 모드' 카드는 없다", async () => {
    const html = await settingsHtml();
    expect(html).not.toContain("내 기기 코드");
    expect(html).not.toContain("이어 쓰기");
    expect(html).not.toContain("분석 모드");
    expect(html).not.toContain("/link#");
  });

  it("SET-1 기기 코드는 아이폰 단축어 카드 안의 [코드 복사]에만 있고 글자로 그리지 않는다", async () => {
    const html = await settingsHtml();
    const ios = html.slice(html.indexOf('id="ios-title"'), html.indexOf("</section>", html.indexOf('id="ios-title"')));
    expect(ios).toContain("코드 복사");
    expect(html).not.toContain(`>${CODE}<`);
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

  it("SET-1 휴지통 바로가기와 '사용법 다시 보기'", async () => {
    const html = await settingsHtml();
    expect(html).toContain('href="/trash"');
    expect(html).toContain("사용법 다시 보기");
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
  it("셸·내비에는 코드가 없고 서비스명은 'Team 2 MVP'", async () => {
    const { AppShell } = await import("@/components/AppShell");
    const html = renderToStaticMarkup(createElement(AppShell, null, "본문"));
    expect(html).not.toContain(CODE);
    expect(html).toMatch(/Team.*2.*MVP/);
    expect(html).not.toContain("스크랩");
  });

  it("§2 데모 모드(mock)이면 셸에 '데모' 표시, 실제 분석이면 없음", async () => {
    const { AppShell } = await import("@/components/AppShell");
    expect(renderToStaticMarkup(createElement(AppShell, null, "본문"))).toContain("데모");
    vi.stubEnv("ANTHROPIC_API_KEY", "k");
    expect(renderToStaticMarkup(createElement(AppShell, null, "본문"))).not.toContain("데모");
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

describe("§4.1 ACC-7 설정 화면의 계정 카드", () => {
  it("ACC-7 로그인 전: 선택이라는 안내와 로그인·회원가입 버튼", async () => {
    const html = await settingsHtml();
    const card = html.slice(html.indexOf('id="account-title"'), html.indexOf("</section>", html.indexOf('id="account-title"')));
    expect(card).toContain("로그인하지 않아도 쓸 수 있어요");
    expect(card).toContain('href="/login"');
    expect(card).toContain('href="/signup"');
    expect(card).not.toContain("로그아웃");
  });

  it("ACC-7 로그인 뒤: 이메일과 로그아웃 버튼", async () => {
    const { getAccountService } = await import("@/server/auth");
    const email = `me-${Date.now()}@example.com`;
    await getAccountService().signUp(CODE, { email, password: "correct-horse-9" });

    const html = await settingsHtml();
    const card = html.slice(html.indexOf('id="account-title"'), html.indexOf("</section>", html.indexOf('id="account-title"')));
    expect(card).toContain(email);
    expect(card).toContain("로그아웃");
    expect(card).not.toContain('href="/signup"');
  });
});
