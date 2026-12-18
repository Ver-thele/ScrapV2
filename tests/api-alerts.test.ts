import { randomUUID } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AlertsResponseSchema, TriggerResponseSchema } from "@/domain/alert";
import { ProductListResponseSchema, ProductResponseSchema, type Product } from "@/domain/product";

/** S3: /api/alerts·/api/alerts/dismiss·/api/triggers·/api/cards (SPEC §9), 기기 분리. */

let cookieValue: string | undefined;

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (name === "sid" && cookieValue !== undefined ? { name, value: cookieValue } : undefined),
  }),
}));

// UTC 12월 3일(목) 15:30 = KST 12월 4일(금) 00:30. 서버 로컬(UTC)로 계산하면 하루가 어긋나는 시각.
const NOW = new Date("2026-12-03T15:30:00Z");

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
  cookieValue = randomUUID();
  vi.stubEnv("STORE", "memory");
  vi.stubEnv("ANTHROPIC_API_KEY", "");
  vi.stubEnv("EXTRACTOR", "mock");
  vi.stubEnv("LIMIT_PER_DEVICE", "");
  vi.stubEnv("LIMIT_GLOBAL", "");
});
afterEach(() => {
  vi.useRealTimers();
});

const routes = async () => ({
  products: await import("@/app/api/products/route"),
  product: await import("@/app/api/products/[id]/route"),
  alerts: await import("@/app/api/alerts/route"),
  dismiss: await import("@/app/api/alerts/dismiss/route"),
  triggers: await import("@/app/api/triggers/route"),
  trigger: await import("@/app/api/triggers/[id]/route"),
  cards: await import("@/app/api/cards/route"),
});

const jsonReq = (method: string, body: unknown) =>
  new Request("http://localhost/api", { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
const get = () => new Request("http://localhost/api");
const ctx = (id: string) => ({ params: Promise.resolve({ id }) });

async function alerts() {
  const { alerts } = await routes();
  const res = await alerts.GET(get());
  expect(res.status).toBe(200);
  return AlertsResponseSchema.parse(await res.json());
}

/** mock 분석기에서 할인 중인 상품이 나올 때까지 담는다. */
async function addOnSale(): Promise<Product> {
  const { products } = await routes();
  for (let i = 0; i < 50; i++) {
    const res = await products.POST(jsonReq("POST", { url: `https://www.musinsa.com/products/${randomUUID()}` }));
    const { product } = ProductResponseSchema.parse(await res.json());
    if (product.discount.isOnSale) return product;
  }
  throw new Error("할인 상품을 만들지 못했어요");
}
async function patch(id: string, body: unknown) {
  const { product } = await routes();
  const res = await product.PATCH(jsonReq("PATCH", body), ctx(id));
  expect(res.status).toBe(200);
  return ProductResponseSchema.parse(await res.json()).product;
}

describe("SCH POST /api/triggers", () => {
  it("SCH-1 '다음주 수요일 결혼식'·'내일 미팅'은 KST 날짜로 저장된다(서버는 UTC)", async () => {
    const { triggers } = await routes();
    const res = await triggers.POST(jsonReq("POST", { text: "다음주 수요일 결혼식" }));
    expect(res.status).toBe(201);
    expect(TriggerResponseSchema.parse(await res.json()).trigger).toMatchObject({
      title: "결혼식",
      date: "2026-12-09",
      notifyOn: "2026-12-02",
      dismissed: false,
    });
    const tomorrow = TriggerResponseSchema.parse(await (await triggers.POST(jsonReq("POST", { text: "내일 미팅" }))).json());
    expect(tomorrow.trigger.date).toBe("2026-12-05"); // KST 오늘 = 12월 4일
  });

  it("SCH-1 날짜를 못 읽으면 400과 안내, date를 주면 그 날짜, 지난 날짜·잘못된 형식은 400", async () => {
    const { triggers } = await routes();
    const noDate = await triggers.POST(jsonReq("POST", { text: "친구 결혼식" }));
    expect(noDate.status).toBe(400);
    expect((await noDate.json()).error).toContain("날짜를 찾지 못했어요");
    const picked = await triggers.POST(jsonReq("POST", { text: "친구 결혼식", date: "2026-12-24" }));
    expect(TriggerResponseSchema.parse(await picked.json()).trigger.date).toBe("2026-12-24");
    const past = await triggers.POST(jsonReq("POST", { text: "결혼식", date: "2026-12-03" })); // KST로는 어제
    expect(past.status).toBe(400);
    expect((await past.json()).error).toBe("이미 지난 날짜예요.");
    expect((await triggers.POST(jsonReq("POST", { text: "결혼식", date: "12/24" }))).status).toBe(400);
    expect((await triggers.POST(jsonReq("POST", { text: "   " }))).status).toBe(400);
    expect((await triggers.POST(jsonReq("POST", { text: "결혼식", extra: 1 }))).status).toBe(400);
  });

  it("SCH-4·NOTI-2 7일 이내 일정은 바로 '지금 볼 알림'이 되고 배지가 오른다. 확인하면 내려가고 다시 보기하면 오른다", async () => {
    const { triggers, trigger } = await routes();
    expect((await alerts()).badge.alerts).toBe(0);
    const t = TriggerResponseSchema.parse(await (await triggers.POST(jsonReq("POST", { text: "다음주 수요일 결혼식" }))).json()).trigger;
    await triggers.POST(jsonReq("POST", { text: "12월 25일 파티" })); // 예정(배지 X)

    const a = await alerts();
    expect(a.schedule.map((s) => [s.trigger.title, s.due])).toEqual([
      ["결혼식", true],
      ["파티", false],
    ]);
    expect(a.schedule[0]!.headline).toBe("12월 9일 (수) 결혼식까지 5일 남았어요");
    expect(a.badge.alerts).toBe(1);

    expect((await trigger.PATCH(jsonReq("PATCH", { dismissed: true }), ctx(t.id))).status).toBe(200);
    expect((await alerts()).badge.alerts).toBe(0);
    await trigger.PATCH(jsonReq("PATCH", { dismissed: false }), ctx(t.id));
    expect((await alerts()).badge.alerts).toBe(1);

    expect((await trigger.DELETE(get(), ctx(t.id))).status).toBe(200);
    expect((await alerts()).schedule.map((s) => s.trigger.title)).toEqual(["파티"]);
    expect((await trigger.DELETE(get(), ctx(t.id))).status).toBe(404);
  });

  it("SCH-1 저장한 일정에는 해석 결과(interpretation)가 남는다(키 없음 → 규칙 예비)", async () => {
    const { triggers } = await routes();
    const t = TriggerResponseSchema.parse(await (await triggers.POST(jsonReq("POST", { text: "다음주 수요일 결혼식" }))).json()).trigger;
    expect(t.interpretation?.occasion).toBe("결혼식");
    expect(t.interpretation?.styleTags).toContain("결혼식");
  });

  it("SCH-5 PATCH {date}로 날짜를 고치면 notifyOn도 바뀐다. 지난 날짜·잘못된 형식은 400, 다른 기기 일정은 404", async () => {
    const { triggers, trigger, } = await routes();
    const t = TriggerResponseSchema.parse(await (await triggers.POST(jsonReq("POST", { text: "다음주 수요일 결혼식" }))).json()).trigger;
    const res = await trigger.PATCH(jsonReq("PATCH", { date: "2026-12-20" }), ctx(t.id));
    expect(res.status).toBe(200);
    expect(TriggerResponseSchema.parse(await res.json()).trigger).toMatchObject({ date: "2026-12-20", notifyOn: "2026-12-13" });
    expect((await trigger.PATCH(jsonReq("PATCH", { date: "2026-12-01" }), ctx(t.id))).status).toBe(400);
    expect((await trigger.PATCH(jsonReq("PATCH", { date: "12/20" }), ctx(t.id))).status).toBe(400);
    expect((await trigger.PATCH(jsonReq("PATCH", { date: "2026-12-20", dismissed: true }), ctx(t.id))).status).toBe(400);
    cookieValue = randomUUID();
    expect((await trigger.PATCH(jsonReq("PATCH", { date: "2026-12-21" }), ctx(t.id))).status).toBe(404);
  });

  it("SCH-3 일정 알림에 결정 대기 상품 추천이 붙는다(최대 6개, 이유 칩)", async () => {
    const { triggers } = await routes();
    for (let i = 0; i < 3; i++) await addOnSale();
    await triggers.POST(jsonReq("POST", { text: "내일 여행" }));
    const [s] = (await alerts()).schedule;
    expect(s!.items.length).toBeLessThanOrEqual(6);
    for (const r of s!.items) {
      expect(r.product.status).toBe("saved");
      expect(r.reasons.length).toBeGreaterThan(0);
    }
  });
});

describe("MB-3~MB-6 무조건 살 것 알림 (GET /api/alerts, POST /api/alerts/dismiss)", () => {
  it("MB-3·NOTI-2 할인 중인 상품에 별을 켜면 배지가 1 오르고, [확인]하면 내려간다", async () => {
    const { dismiss } = await routes();
    const p = await addOnSale();
    const before = (await alerts()).badge.alerts;
    await patch(p.id, { mustBuy: true });

    const a = await alerts();
    expect(a.badge.alerts).toBe(before + 1);
    expect(a.mustBuy.active.map((x) => x.product.id)).toEqual([p.id]);
    const key = a.mustBuy.active[0]!.key;
    expect(key).toMatch(new RegExp(`^mustbuy:${p.id}:(a|b):`));

    const res = await dismiss.POST(jsonReq("POST", { key }));
    expect(res.status).toBe(200);
    const after = await alerts();
    expect(after.badge.alerts).toBe(before);
    expect(after.mustBuy.active).toEqual([]);
  });

  it("MB-4 확인한 뒤 종료일이 바뀌면 다시 뜬다", async () => {
    const { dismiss } = await routes();
    const p = await addOnSale();
    await patch(p.id, { mustBuy: true });
    await patch(p.id, { discountEndsOn: "2026-12-20" }); // (b)
    const key = (await alerts()).mustBuy.active[0]!.key;
    expect(key).toBe(`mustbuy:${p.id}:b:2026-12-20`);
    await dismiss.POST(jsonReq("POST", { key }));
    expect((await alerts()).mustBuy.active).toEqual([]);
    await patch(p.id, { discountEndsOn: "2026-12-06" }); // 2일 남음 → (a)
    expect((await alerts()).mustBuy.active.map((x) => x.key)).toEqual([`mustbuy:${p.id}:a:2026-12-06`]);
  });

  it("MB-5·TR-2 샀어요·삭제하면 알림이 사라진다", async () => {
    const { product } = await routes();
    const a1 = await addOnSale();
    const a2 = await addOnSale();
    await patch(a1.id, { mustBuy: true });
    await patch(a2.id, { mustBuy: true });
    expect((await alerts()).mustBuy.active).toHaveLength(2);
    await patch(a1.id, { status: "purchased" });
    await product.DELETE(get(), ctx(a2.id));
    const after = await alerts();
    expect(after.mustBuy).toEqual({ active: [], waiting: [] });
    expect(after.badge.alerts).toBe(0);
  });

  it("MB-6 할인 중이 아닌 무조건 살 것은 '기다리는 중'(waiting)에 들어가고 배지에는 세지 않는다", async () => {
    const { products } = await routes();
    let notOnSale: Product | null = null;
    for (let i = 0; i < 50 && !notOnSale; i++) {
      const res = await products.POST(jsonReq("POST", { url: `https://www.musinsa.com/products/${randomUUID()}` }));
      const { product } = ProductResponseSchema.parse(await res.json());
      if (!product.discount.isOnSale) notOnSale = product;
    }
    await patch(notOnSale!.id, { mustBuy: true });
    const a = await alerts();
    expect(a.mustBuy.waiting.map((p) => p.id)).toEqual([notOnSale!.id]);
    expect(a.badge.alerts).toBe(0);
  });

  it("MB-4 dismiss: 키 형식이 틀리면 400, 없는 상품·다른 기기 상품의 키는 404", async () => {
    const { dismiss } = await routes();
    expect((await dismiss.POST(jsonReq("POST", { key: "hello" }))).status).toBe(400);
    expect((await dismiss.POST(jsonReq("POST", {}))).status).toBe(400);
    expect((await dismiss.POST(jsonReq("POST", { key: `mustbuy:${randomUUID()}:a:none` }))).status).toBe(404);

    const p = await addOnSale();
    await patch(p.id, { mustBuy: true });
    const key = (await alerts()).mustBuy.active[0]!.key;
    cookieValue = randomUUID(); // 다른 기기
    expect((await dismiss.POST(jsonReq("POST", { key }))).status).toBe(404);
  });
});

describe("CLN-1 GET /api/cards", () => {
  it("CLN-1·NOTI-2 종료일을 오늘로 넣은 할인 상품이 정리 카드에 뜨고 정리 배지에 센다. 결정하면 빠진다", async () => {
    const { cards } = await routes();
    const p = await addOnSale();
    const other = await addOnSale();
    await patch(other.id, { discountEndsOn: "2026-12-10" }); // 24시간 밖
    await patch(p.id, { discountEndsOn: "2026-12-04" }); // KST 오늘
    const list = ProductListResponseSchema.parse(await (await cards.GET(get())).json()).products;
    expect(list.map((x) => x.id)).toEqual([p.id]);
    expect((await alerts()).badge.cards).toBe(1);

    await patch(p.id, { status: "dropped" });
    expect(ProductListResponseSchema.parse(await (await cards.GET(get())).json()).products).toEqual([]);
    expect((await alerts()).badge.cards).toBe(0);
  });

  it("CLN-1 무조건 살 것이 먼저 온다", async () => {
    const { cards } = await routes();
    const a = await addOnSale();
    const b = await addOnSale();
    await patch(a.id, { discountEndsOn: "2026-12-04" });
    await patch(b.id, { discountEndsOn: "2026-12-04" });
    await patch(b.id, { mustBuy: true });
    const list = ProductListResponseSchema.parse(await (await cards.GET(get())).json()).products;
    expect(list.map((x) => x.id)).toEqual([b.id, a.id]);
  });
});

describe("기기 분리", () => {
  it("기기 분리 다른 기기의 일정·알림·정리 카드는 보이지 않고, 일정 확인·삭제는 404", async () => {
    const { triggers, trigger, cards } = await routes();
    const t = TriggerResponseSchema.parse(await (await triggers.POST(jsonReq("POST", { text: "내일 결혼식" }))).json()).trigger;
    const p = await addOnSale();
    await patch(p.id, { mustBuy: true });
    await patch(p.id, { discountEndsOn: "2026-12-04" });

    cookieValue = randomUUID();
    const a = await alerts();
    expect(a).toEqual({ mustBuy: { active: [], waiting: [] }, schedule: [], badge: { alerts: 0, cards: 0 } });
    expect(ProductListResponseSchema.parse(await (await cards.GET(get())).json()).products).toEqual([]);
    expect((await trigger.PATCH(jsonReq("PATCH", { dismissed: true }), ctx(t.id))).status).toBe(404);
    expect((await trigger.DELETE(get(), ctx(t.id))).status).toBe(404);
  });

  it("sid 쿠키가 없으면 401", async () => {
    const { alerts: route } = await routes();
    cookieValue = undefined;
    expect((await route.GET(get())).status).toBe(401);
  });
});
