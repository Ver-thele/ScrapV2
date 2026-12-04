import { beforeEach, describe, expect, it, vi } from "vitest";

const VALID = "3f2b8c1e-6a4d-4f7e-9b2a-1c3d5e7f9a0b";
let cookieValue: string | undefined = VALID;

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (name === "sid" && cookieValue !== undefined ? { name, value: cookieValue } : undefined),
  }),
}));

beforeEach(() => {
  cookieValue = VALID;
  vi.stubEnv("STORE", "memory");
  vi.stubEnv("ANTHROPIC_API_KEY", "");
  vi.stubEnv("EXTRACTOR", "");
});

describe("§9 GET /api/me", () => {
  it("§9 {code, mode}를 돌려주고 캐시하지 않는다", async () => {
    const { GET } = await import("@/app/api/me/route");
    const res = await GET();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ code: VALID, mode: "mock" });
    expect(res.headers.get("cache-control")).toContain("no-store");
  });

  it("§4 처음 본 기기면 devices 행을 만든다", async () => {
    const { GET } = await import("@/app/api/me/route");
    const { getRepo } = await import("@/server/repo");
    await GET();
    expect(await getRepo().devices.exists(VALID)).toBe(true);
  });

  it("§2 키가 있으면 mode=real", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "k");
    const { GET } = await import("@/app/api/me/route");
    expect((await (await GET()).json()).mode).toBe("real");
  });

  it("§4 sid가 없으면 401과 한국어 문장, 코드는 담지 않는다", async () => {
    cookieValue = undefined;
    const { GET } = await import("@/app/api/me/route");
    const res = await GET();
    expect(res.status).toBe(401);
    const body = await res.json();
    expect(typeof body.error).toBe("string");
    expect(body.code).toBeUndefined();
  });
});
