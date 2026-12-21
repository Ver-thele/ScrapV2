import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { newProduct } from "./helpers/products";

let sid: string | undefined;
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: (name: string) => (name === "sid" && sid ? { name, value: sid } : undefined) }),
}));

beforeEach(() => {
  vi.stubEnv("STORE", "memory");
  vi.stubEnv("ANTHROPIC_API_KEY", "");
  vi.stubEnv("EXTRACTOR", "mock");
  sid = undefined;
  // 테스트마다 새 저장소·계정(globalThis에 두는 개발용 캐시를 비운다)
  const g = globalThis as Record<string, unknown>;
  delete g.__scrapRepo;
  delete g.__scrapAuth;
});

const post = (path: string, body?: unknown) =>
  new Request(`http://localhost${path}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

async function deps() {
  const { getRepo } = await import("@/server/repo");
  const { getAuthGateway } = await import("@/server/auth");
  return { repo: getRepo(), auth: getAuthGateway() };
}

async function newDevice() {
  const { repo } = await deps();
  const id = randomUUID();
  await repo.devices.ensure(id);
  return id;
}

const PW = "correct-horse-9";

async function registered(email: string, deviceId: string) {
  sid = deviceId;
  return (await import("@/app/api/auth/signup/route")).POST(post("/api/auth/signup", { email, password: PW }));
}

describe("§4.1 /api/auth", () => {
  it("ACC-1 가입하면 바로 로그인: sid는 그대로 계정 저장함이 되고 쿠키를 다시 준다, 비밀번호는 응답에 없다", async () => {
    const d = await newDevice();
    const res = await registered("me@example.com", d);
    expect(res.status).toBe(200);
    const text = JSON.stringify(await res.json());
    expect(JSON.parse(text)).toEqual({ ok: true, merged: 0 });
    expect(text).not.toContain(PW);
    expect(res.cookies.get("sid")?.value).toBe(d);
    expect(res.cookies.get("sid")?.httpOnly).toBe(true);
  });

  it("ACC-1 이미 가입한 이메일은 400과 로그인 안내", async () => {
    await registered("me@example.com", await newDevice());
    const res = await registered("me@example.com", await newDevice());
    expect(res.status).toBe(400);
    expect((await res.json()).error).toContain("이미 가입한 이메일");
    expect(res.cookies.get("sid")).toBeUndefined();
  });

  it("ACC-1 짧은 비밀번호는 400과 한국어 문장, 비밀번호는 문장에 없다", async () => {
    const res = await (await import("@/app/api/auth/signup/route")).POST(post("/api/auth/signup", { email: "me@example.com", password: "abc12" }));
    expect(res.status).toBe(400);
    const body = JSON.stringify(await res.json());
    expect(body).toContain("8자 이상");
    expect(body).not.toContain("abc12");
  });

  it("ACC-3·ACC-4 로그인: sid를 계정 저장함으로 바꾸고 이 기기의 상품을 합친다", async () => {
    const home = await newDevice();
    await registered("me@example.com", home);
    const phone = await newDevice();
    const { repo } = await deps();
    await repo.products.insert(phone, newProduct());
    sid = phone;

    const res = await (await import("@/app/api/auth/login/route")).POST(post("/api/auth/login", { email: "ME@example.com", password: PW }));

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, merged: 1 });
    const cookie = res.cookies.get("sid");
    expect(cookie?.value).toBe(home);
    expect(cookie?.sameSite).toBe("lax");
    expect(cookie?.maxAge).toBe(400 * 24 * 60 * 60);
  });

  it("ACC-3 틀린 비밀번호는 400, 쿠키를 바꾸지 않는다", async () => {
    await registered("me@example.com", await newDevice());
    sid = await newDevice();
    const res = await (await import("@/app/api/auth/login/route")).POST(post("/api/auth/login", { email: "me@example.com", password: "nope-nope" }));
    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe("이메일이나 비밀번호가 맞지 않아요.");
    expect(res.cookies.get("sid")).toBeUndefined();
  });

  it("ACC-5 로그아웃: 새 sid(빈 저장함)", async () => {
    const home = await newDevice();
    await registered("me@example.com", home);
    sid = home;
    const res = await (await import("@/app/api/auth/logout/route")).POST(post("/api/auth/logout"));
    expect(await res.json()).toEqual({ ok: true });
    const next = res.cookies.get("sid")?.value;
    expect(next).toMatch(/^[0-9a-f-]{36}$/);
    expect(next).not.toBe(home);
  });

  it("ACC-6 비밀번호 찾기: 없는 이메일이어도 {ok: true}", async () => {
    const res = await (await import("@/app/api/auth/forgot/route")).POST(post("/api/auth/forgot", { email: "ghost@example.com" }));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
  });

  it("ACC-6 재설정 링크가 틀리면 400 문장", async () => {
    const res = await (await import("@/app/api/auth/reset/route")).POST(post("/api/auth/reset", { tokenHash: "not-a-real-token", password: "new-password-1" }));
    expect(res.status).toBe(400);
    expect((await res.json()).error).toContain("링크가 만료");
  });
});

describe("§4.1 합쳐진 옛 기기 코드", () => {
  it("ACC-4 §7.3 아이폰 단축어의 옛 코드로 담으면 계정 저장함에 들어간다", async () => {
    const home = await newDevice();
    await registered("me@example.com", home);
    const phone = await newDevice();
    sid = phone;
    await (await import("@/app/api/auth/login/route")).POST(post("/api/auth/login", { email: "me@example.com", password: PW }));

    const res = await (await import("@/app/api/ingest/route")).POST(
      new Request("http://localhost/api/ingest", {
        method: "POST",
        headers: { "content-type": "application/json", "x-scrap-code": phone },
        body: JSON.stringify({ url: "https://www.musinsa.com/products/1234567" }),
      }),
    );
    expect((await res.json()).ok).toBe(true);
    const { repo } = await deps();
    expect(await repo.products.list(home)).toHaveLength(1);
    expect(await repo.products.list(phone)).toEqual([]);
  });
});

describe("§4.1 다른 사이트에서 온 요청", () => {
  it("ACC-3 Origin이 다른 사이트면 403, 쿠키를 바꾸지 않는다(로그인 CSRF)", async () => {
    const req = new Request("http://localhost/api/auth/login", {
      method: "POST",
      headers: { "content-type": "application/json", origin: "https://evil.example" },
      body: JSON.stringify({ email: "me@example.com", password: PW }),
    });
    const res = await (await import("@/app/api/auth/login/route")).POST(req);
    expect(res.status).toBe(403);
    expect(res.cookies.get("sid")).toBeUndefined();
  });

  it("ACC-5 다른 사이트에서 로그아웃시킬 수 없다", async () => {
    const req = new Request("http://localhost/api/auth/logout", { method: "POST", headers: { origin: "null" } });
    const res = await (await import("@/app/api/auth/logout/route")).POST(req);
    expect(res.status).toBe(403);
    expect(res.cookies.get("sid")).toBeUndefined();
  });

  it("ACC-3 같은 주소의 Origin은 받는다", async () => {
    await registered("me@example.com", await newDevice());
    const req = new Request("http://localhost/api/auth/login", {
      method: "POST",
      headers: { "content-type": "application/json", origin: "http://localhost", host: "localhost" },
      body: JSON.stringify({ email: "me@example.com", password: PW }),
    });
    expect((await (await import("@/app/api/auth/login/route")).POST(req)).status).toBe(200);
  });
});
