import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

// /api/ingest는 쿠키가 아니라 헤더로 기기를 찾는다(SPEC §4·§7.3). 쿠키를 읽으면 오히려 실패해야 한다.
vi.mock("next/headers", () => ({
  cookies: async () => {
    throw new Error("ingest는 쿠키를 읽지 않아요");
  },
}));

const WRONG = "기기 코드가 맞지 않아요. Team 2 MVP 설정 화면에서 코드를 다시 복사해 주세요.";

let png: Uint8Array<ArrayBuffer>;
beforeAll(async () => {
  png = new Uint8Array(await sharp({ create: { width: 40, height: 40, channels: 3, background: "#00ff00" } }).png().toBuffer());
});

beforeEach(() => {
  vi.stubEnv("STORE", "memory");
  vi.stubEnv("ANTHROPIC_API_KEY", "");
  vi.stubEnv("EXTRACTOR", "mock");
  vi.stubEnv("LIMIT_PER_DEVICE", "");
  vi.stubEnv("LIMIT_GLOBAL", "");
});

const route = () => import("@/app/api/ingest/route");

async function newDevice() {
  const { getRepo } = await import("@/server/repo");
  const id = randomUUID();
  await getRepo().devices.ensure(id);
  return id;
}

function jsonReq(body: unknown, code?: string | null) {
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (code) headers["x-scrap-code"] = code;
  return new Request("http://localhost/api/ingest", { method: "POST", headers, body: JSON.stringify(body) });
}

describe("§7.3 POST /api/ingest", () => {
  it("§6 분석하는 라우트는 maxDuration = 300", async () => {
    expect((await route()).maxDuration).toBe(300);
  });

  it("§7.3 JSON {url} → 200 {ok: true, name, category}", async () => {
    const code = await newDevice();
    const res = await (await route()).POST(jsonReq({ url: "https://www.musinsa.com/products/777" }, code));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(Object.keys(body).sort()).toEqual(["category", "name", "ok"]);
    expect(body.ok).toBe(true);
    expect(typeof body.name).toBe("string");
    expect(body.name.length).toBeGreaterThan(0);
    expect(typeof body.category).toBe("string");
    expect(res.headers.get("cache-control")).toContain("no-store");
  });

  it("§7.3 multipart file(스크린샷) → 200 {ok: true, name, category}", async () => {
    const code = await newDevice();
    const fd = new FormData();
    fd.append("file", new File([png], "shot.png", { type: "image/png" }));
    const res = await (await route()).POST(
      new Request("http://localhost/api/ingest", { method: "POST", headers: { "x-scrap-code": code }, body: fd }),
    );
    expect(res.status).toBe(200);
    expect((await res.json()).ok).toBe(true);
  });

  it("§7.3 공유 시트가 글과 함께 준 url에서도 주소만 골라 담는다", async () => {
    const code = await newDevice();
    const res = await (await route()).POST(jsonReq({ url: "니트 https://www.musinsa.com/products/779 확인" }, code));
    expect((await res.json()).ok).toBe(true);
  });

  it("§4 헤더의 기기 저장함에 담긴다", async () => {
    const code = await newDevice();
    const other = await newDevice();
    await (await route()).POST(jsonReq({ url: "https://www.musinsa.com/products/778" }, code));
    const { getProductService } = await import("@/server/products");
    expect(await getProductService().list(code)).toHaveLength(1);
    expect(await getProductService().list(other)).toHaveLength(0);
  });

  it("§7.3 헤더가 없으면 200 {ok: false, error}", async () => {
    const res = await (await route()).POST(jsonReq({ url: "https://www.musinsa.com/products/1" }));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: false, error: WRONG });
  });

  it("§7.3 형식이 틀린 코드면 200 {ok: false, error}", async () => {
    const res = await (await route()).POST(jsonReq({ url: "https://www.musinsa.com/products/1" }, "not-a-uuid"));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: false, error: WRONG });
  });

  it("§7.3 없는 기기 코드면 200 {ok: false, error}, 기기를 새로 만들지 않는다", async () => {
    const ghost = randomUUID();
    const res = await (await route()).POST(jsonReq({ url: "https://www.musinsa.com/products/1" }, ghost));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: false, error: WRONG });
    const { getRepo } = await import("@/server/repo");
    expect(await getRepo().devices.exists(ghost)).toBe(false);
  });

  it("§7.3 쿼리스트링의 코드는 쓰지 않는다(로그에 남는다)", async () => {
    const code = await newDevice();
    const req = new Request(`http://localhost/api/ingest?code=${code}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ url: "https://www.musinsa.com/products/2" }),
    });
    expect(await (await (await route()).POST(req)).json()).toEqual({ ok: false, error: WRONG });
  });

  it("§7.3 링크도 파일도 없으면 200 {ok: false, error}", async () => {
    const code = await newDevice();
    const res = await (await route()).POST(jsonReq({}, code));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.ok).toBe(false);
    expect(typeof body.error).toBe("string");
  });

  it("§7.3 본문이 JSON이 아니어도 200 {ok: false, error}", async () => {
    const code = await newDevice();
    const req = new Request("http://localhost/api/ingest", {
      method: "POST",
      headers: { "x-scrap-code": code, "content-type": "application/json" },
      body: "not json",
    });
    const res = await (await route()).POST(req);
    expect(res.status).toBe(200);
    expect((await res.json()).ok).toBe(false);
  });

  it("§6 분석 횟수를 넘으면 200 {ok: false, error: 한도 문장}", async () => {
    vi.stubEnv("LIMIT_PER_DEVICE", "1");
    const code = await newDevice();
    const { POST } = await route();
    expect((await (await POST(jsonReq({ url: "https://www.musinsa.com/products/10" }, code))).json()).ok).toBe(true);
    const res = await POST(jsonReq({ url: "https://www.musinsa.com/products/11" }, code));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: false, error: "오늘 분석 횟수를 다 썼어요. 내일 다시 시도해 주세요." });
  });

  it("§4 오류 응답에 기기 코드를 담지 않는다", async () => {
    const code = await newDevice();
    const res = await (await route()).POST(jsonReq({}, code));
    expect(JSON.stringify(await res.json())).not.toContain(code);
  });
});
