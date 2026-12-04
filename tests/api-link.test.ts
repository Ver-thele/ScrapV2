import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";

// /api/link는 쿠키를 읽지 않고 덮어쓴다.
vi.mock("next/headers", () => ({
  cookies: async () => {
    throw new Error("link는 쿠키를 읽지 않아요");
  },
}));

beforeEach(() => {
  vi.stubEnv("STORE", "memory");
});

const route = () => import("@/app/api/link/route");
const req = (body: unknown) =>
  new Request("http://localhost/api/link", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });

async function existingDevice() {
  const { getRepo } = await import("@/server/repo");
  const id = randomUUID();
  await getRepo().devices.ensure(id);
  return id;
}

describe("§4·§9 POST /api/link", () => {
  it("§4 있는 코드면 sid 쿠키를 그 코드로 바꾼다 (HttpOnly, SameSite=Lax, Path=/, 400일)", async () => {
    const code = await existingDevice();
    const res = await (await route()).POST(req({ code }));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    const cookie = res.cookies.get("sid");
    expect(cookie?.value).toBe(code);
    expect(cookie?.httpOnly).toBe(true);
    expect(cookie?.sameSite).toBe("lax");
    expect(cookie?.path).toBe("/");
    expect(cookie?.maxAge).toBe(400 * 24 * 60 * 60);
    expect(res.headers.get("cache-control")).toContain("no-store");
  });

  it("§4 앞뒤 공백과 대문자는 정리해서 받는다", async () => {
    const code = await existingDevice();
    const res = await (await route()).POST(req({ code: `  ${code.toUpperCase()}\n` }));
    expect(res.status).toBe(200);
    expect(res.cookies.get("sid")?.value).toBe(code);
  });

  it("§9 형식이 틀린 코드는 400이고 쿠키를 바꾸지 않는다", async () => {
    const res = await (await route()).POST(req({ code: "hello" }));
    expect(res.status).toBe(400);
    expect(typeof (await res.json()).error).toBe("string");
    expect(res.cookies.get("sid")).toBeUndefined();
  });

  it("§9 code가 없거나 JSON이 아니어도 400", async () => {
    expect((await (await route()).POST(req({}))).status).toBe(400);
    expect((await (await route()).POST(req("not json"))).status).toBe(400);
  });

  it("§9 없는 코드는 404이고 쿠키를 바꾸지 않으며 기기를 만들지 않는다", async () => {
    const ghost = randomUUID();
    const res = await (await route()).POST(req({ code: ghost }));
    expect(res.status).toBe(404);
    expect(res.cookies.get("sid")).toBeUndefined();
    const { getRepo } = await import("@/server/repo");
    expect(await getRepo().devices.exists(ghost)).toBe(false);
  });

  it("§4 오류 문장에 입력한 코드를 되돌려 주지 않는다", async () => {
    const ghost = randomUUID();
    const body = JSON.stringify(await (await (await route()).POST(req({ code: ghost }))).json());
    expect(body).not.toContain(ghost);
  });
});
