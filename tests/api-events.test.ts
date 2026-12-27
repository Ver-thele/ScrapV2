import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";

/** SPEC §8.12 POST /api/events(LOG-5·6·8)와 라우트별 담기 경로(LOG-4 channel). */

let cookieValue: string | undefined;

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (name === "sid" && cookieValue !== undefined ? { name, value: cookieValue } : undefined),
  }),
}));

beforeEach(() => {
  cookieValue = randomUUID();
  vi.stubEnv("STORE", "memory");
  vi.stubEnv("ANTHROPIC_API_KEY", "");
  vi.stubEnv("EXTRACTOR", "mock");
  vi.stubEnv("LIMIT_PER_DEVICE", "");
  vi.stubEnv("LIMIT_GLOBAL", "");
});

const events = () => import("@/app/api/events/route");
const repo = async () => (await import("@/server/repo")).getRepo();
const list = async (d = cookieValue!) => (await repo()).events.list(d);

const post = (body: unknown, headers: Record<string, string> = {}) =>
  new Request("http://localhost/api/events", {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });

describe("§8.12 POST /api/events", () => {
  it("LOG-5 shop_opened {from} → 204, 이 기기에 남는다", async () => {
    const res = await (await events()).POST(post({ name: "shop_opened", props: { from: "info" } }));
    expect(res.status).toBe(204);
    expect(await list()).toMatchObject([{ name: "shop_opened", props: { from: "info" } }]);
  });

  it("LOG-6 card_action {action} → 204", async () => {
    const res = await (await events()).POST(post({ name: "card_action", props: { action: "purchased" } }));
    expect(res.status).toBe(204);
    expect((await list()).map((e) => e.props)).toEqual([{ action: "purchased" }]);
  });

  it("LOG-5·LOG-6 상품 번호와 누른 화면을 함께 남긴다", async () => {
    const productId = randomUUID();
    const bodies = [
      { name: "shop_opened", props: { from: "alerts", productId } },
      { name: "shop_opened", props: { from: "cards", productId } },
      { name: "card_action", props: { action: "purchased", view: "cards", productId } },
      { name: "card_action", props: { action: "must_buy_on", view: "saved", productId } },
    ];
    for (const body of bodies) expect((await (await events()).POST(post(body))).status).toBe(204);
    expect((await list()).map((e) => e.props)).toEqual(bodies.map((b) => b.props));
  });

  it("LOG-8 모르는 이름·서버 전용 이름·모르는 props는 400(한국어 문장), 남기지 않는다", async () => {
    const route = await events();
    for (const body of [
      { name: "hack", props: {} },
      { name: "product_saved", props: { channel: "web", kind: "link", restored: false } },
      { name: "signed_up", props: {} },
      { name: "card_action", props: { action: "fly" } },
      { name: "shop_opened", props: { from: "photo", url: "https://a.com" } },
      { name: "shop_opened", props: { from: "photo", productId: "https://a.com" } },
      { name: "card_action", props: { action: "menu", view: "nowhere" } },
      "not json",
    ]) {
      const res = await route.POST(post(body));
      expect(res.status).toBe(400);
      expect((await res.json()).error).toMatch(/[가-힣]/);
    }
    expect(await list()).toEqual([]);
  });

  it("LOG-8 본문이 2KB를 넘으면 400", async () => {
    const big = JSON.stringify({ name: "shop_opened", props: { from: "photo" }, pad: "x".repeat(3000) });
    const res = await (await events()).POST(post(big));
    expect(res.status).toBe(400);
  });

  it("LOG-8 기기 쿠키가 없으면 401", async () => {
    cookieValue = undefined;
    const res = await (await events()).POST(post({ name: "shop_opened", props: { from: "photo" } }));
    expect(res.status).toBe(401);
  });
});

describe("§8.12 LOG-4 담기 경로(channel)", () => {
  const savedChannels = async (d?: string) =>
    (await list(d)).filter((e) => e.name === "product_saved").map((e) => e.props.channel);
  const addLink = async (ua?: string) => {
    const { POST } = await import("@/app/api/products/route");
    const headers: Record<string, string> = { "content-type": "application/json" };
    if (ua) headers["user-agent"] = ua;
    const res = await POST(
      new Request("http://localhost/api/products", {
        method: "POST",
        headers,
        body: JSON.stringify({ url: `https://www.musinsa.com/products/${randomUUID()}` }),
      }),
    );
    expect(res.status).toBe(201);
  };

  it("LOG-4 웹 브라우저에서 담으면 web", async () => {
    await addLink("Mozilla/5.0 (Windows NT 10.0) Chrome/130");
    await vi.waitFor(async () => expect(await savedChannels()).toEqual(["web"]));
  });

  it("LOG-4 안드로이드 앱(UA ScrapAndroid)에서 담으면 app", async () => {
    await addLink("Mozilla/5.0 (Linux; Android 15) Chrome/130 ScrapAndroid/0.4.0");
    await vi.waitFor(async () => expect(await savedChannels()).toEqual(["app"]));
  });

  it("LOG-4 아이폰 단축어(/api/ingest)로 담으면 ios", async () => {
    const r = await repo();
    const code = randomUUID();
    await r.devices.ensure(code);
    const { POST } = await import("@/app/api/ingest/route");
    const res = await POST(
      new Request("http://localhost/api/ingest", {
        method: "POST",
        headers: { "content-type": "application/json", "x-scrap-code": code },
        body: JSON.stringify({ url: `https://www.musinsa.com/products/${randomUUID()}` }),
      }),
    );
    expect(res.status).toBe(200);
    await vi.waitFor(async () => expect(await savedChannels(code)).toEqual(["ios"]));
  });

  it("LOG-4 공유하기(/share)로 담으면 share", async () => {
    await (await repo()).devices.ensure(cookieValue!);
    const { resolveShare } = await import("@/app/share/resolveShare");
    const form = new FormData();
    form.set("text", `니트 https://www.musinsa.com/products/${randomUUID()}`);
    await resolveShare(cookieValue!, form);
    await vi.waitFor(async () => expect(await savedChannels()).toEqual(["share"]));
  });
});
