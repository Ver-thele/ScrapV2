import { randomUUID } from "node:crypto";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

let jar: Record<string, string> = {};
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: (name: string) => (name in jar ? { name, value: jar[name] } : undefined) }),
}));
class Redirect extends Error {
  constructor(readonly to: string) {
    super(`redirect ${to}`);
  }
}
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Redirect(to);
  },
  usePathname: () => "/",
}));

beforeEach(() => {
  jar = {};
  vi.stubEnv("STORE", "memory");
});

async function home() {
  const { default: Home } = await import("@/app/page");
  try {
    return { html: renderToStaticMarkup(await Home()), redirectedTo: null };
  } catch (e) {
    if (e instanceof Redirect) return { html: "", redirectedTo: e.to };
    throw e;
  }
}

describe("§4.1 시작 화면(/)", () => {
  it("ACC-0 처음 온 브라우저: 이메일·비밀번호 칸(회색 안내 글자), [로그인], 그 아래 [게스트로 로그인]", async () => {
    jar.sid = randomUUID();
    const { html, redirectedTo } = await home();
    expect(redirectedTo).toBeNull();
    expect(html).toContain('placeholder="이메일을 입력하세요"');
    expect(html).toContain('placeholder="8자리 이상 입력하세요"');
    const login = html.indexOf(">로그인</button>");
    const guest = html.indexOf(">게스트로 로그인</button>");
    expect(login).toBeGreaterThan(-1);
    expect(guest).toBeGreaterThan(login);
    expect(html).toContain("btn btn--primary auth-submit");
    expect(html).toContain("btn btn--guest auth-submit");
    expect(html).toContain('href="/signup"');
  });

  it("ACC-0 [게스트로 로그인]을 고른 브라우저는 바로 저장함으로", async () => {
    jar = { sid: randomUUID(), scrap_entry: "guest" };
    expect((await home()).redirectedTo).toBe("/saved");
  });

  it("ACC-0 로그인한 브라우저는 바로 저장함으로", async () => {
    const d = randomUUID();
    const { getRepo } = await import("@/server/repo");
    await getRepo().devices.ensure(d);
    const { getAccountService } = await import("@/server/auth");
    await getAccountService().signUp(d, { email: `me-${Date.now()}@example.com`, password: "correct-horse-9" });
    jar.sid = d;
    expect((await home()).redirectedTo).toBe("/saved");
  });
});
