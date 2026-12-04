import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { ProductListResponseSchema, ProductResponseSchema } from "@/domain/product";

/** S2: PATCH {mustBuy, mustBuyNote}(MB-1)와 /api/trash*(TR-1~TR-5), 기기 분리. */

let cookieValue: string | undefined;

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (name === "sid" && cookieValue !== undefined ? { name, value: cookieValue } : undefined),
  }),
}));

let png: Uint8Array<ArrayBuffer>;
beforeAll(async () => {
  png = new Uint8Array(await sharp({ create: { width: 40, height: 40, channels: 3, background: "#00ff00" } }).png().toBuffer());
});

beforeEach(() => {
  cookieValue = randomUUID();
  vi.stubEnv("STORE", "memory");
  vi.stubEnv("ANTHROPIC_API_KEY", "");
  vi.stubEnv("EXTRACTOR", "mock");
  vi.stubEnv("LIMIT_PER_DEVICE", "");
  vi.stubEnv("LIMIT_GLOBAL", "");
});

const routes = async () => ({
  list: await import("@/app/api/products/route"),
  one: await import("@/app/api/products/[id]/route"),
  trash: await import("@/app/api/trash/route"),
  trashOne: await import("@/app/api/trash/[id]/route"),
  restore: await import("@/app/api/trash/[id]/restore/route"),
  image: await import("@/app/api/images/[name]/route"),
});

const jsonReq = (method: string, body: unknown) =>
  new Request("http://localhost/api/products", {
    method,
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
const plain = (method: string) => new Request("http://localhost/api/trash", { method });
const ctx = (id: string) => ({ params: Promise.resolve({ id }) });

async function addLink(url = `https://www.musinsa.com/products/${Math.random()}`) {
  const { list } = await routes();
  const res = await list.POST(jsonReq("POST", { url }));
  return { res, body: await res.json(), url };
}
async function addShot() {
  const { list } = await routes();
  const fd = new FormData();
  fd.append("file", new File([png], "shot.png", { type: "image/png" }));
  const res = await list.POST(new Request("http://localhost/api/products", { method: "POST", body: fd }));
  return (await res.json()).product as { id: string; imageUrl: string };
}
async function trashIt(id: string) {
  const { one } = await routes();
  return one.DELETE(plain("DELETE"), ctx(id));
}

describe("MB-1 PATCH {mustBuy, mustBuyNote}", () => {
  it("MB-1 켜면 별·메모·켠 시각이 응답에 있다", async () => {
    const { one } = await routes();
    const { body } = await addLink();
    const res = await one.PATCH(jsonReq("PATCH", { mustBuy: true, mustBuyNote: "월급날 사기" }), ctx(body.product.id));
    expect(res.status).toBe(200);
    const { product } = ProductResponseSchema.parse(await res.json());
    expect(product).toMatchObject({ mustBuy: true, mustBuyNote: "월급날 사기" });
    expect(product.mustBuyAt).not.toBeNull();
  });

  it("MB-1 메모 없이 켜도 되고, 끄면 메모와 켠 시각이 지워진다", async () => {
    const { one } = await routes();
    const { body } = await addLink();
    const on = ProductResponseSchema.parse(await (await one.PATCH(jsonReq("PATCH", { mustBuy: true }), ctx(body.product.id))).json());
    expect(on.product).toMatchObject({ mustBuy: true, mustBuyNote: null });
    await one.PATCH(jsonReq("PATCH", { mustBuy: true, mustBuyNote: "메모" }), ctx(body.product.id));
    const off = ProductResponseSchema.parse(
      await (await one.PATCH(jsonReq("PATCH", { mustBuy: false, mustBuyNote: null }), ctx(body.product.id))).json(),
    );
    expect(off.product).toMatchObject({ mustBuy: false, mustBuyNote: null, mustBuyAt: null });
  });

  it("MB-1 메모가 40자를 넘으면 400과 한국어 문장, 상품은 그대로", async () => {
    const { one } = await routes();
    const { body } = await addLink();
    const res = await one.PATCH(jsonReq("PATCH", { mustBuy: true, mustBuyNote: "가".repeat(41) }), ctx(body.product.id));
    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe("메모는 40자까지 쓸 수 있어요.");
    const after = await (await (await routes()).list.GET(new Request("http://localhost/api/products"))).json();
    expect(after.products[0].mustBuy).toBe(false);
  });

  it("MB-1 본문 형식이 틀리면 400(mustBuy가 불리언이 아님, 모르는 키 섞임)", async () => {
    const { one } = await routes();
    const { body } = await addLink();
    expect((await one.PATCH(jsonReq("PATCH", { mustBuy: "yes" }), ctx(body.product.id))).status).toBe(400);
    expect((await one.PATCH(jsonReq("PATCH", { mustBuy: true, status: "purchased" }), ctx(body.product.id))).status).toBe(400);
    expect((await one.PATCH(jsonReq("PATCH", { mustBuy: true, mustBuyNote: 5 }), ctx(body.product.id))).status).toBe(400);
  });

  it("MB-1 GET ?folder=mustbuy는 결정 대기 + 별 켠 상품만 맨 위부터", async () => {
    const { one, list } = await routes();
    const a = (await addLink()).body.product.id as string;
    const b = (await addLink()).body.product.id as string;
    const c = (await addLink()).body.product.id as string;
    await one.PATCH(jsonReq("PATCH", { mustBuy: true }), ctx(a));
    await one.PATCH(jsonReq("PATCH", { mustBuy: true }), ctx(b));
    await one.PATCH(jsonReq("PATCH", { status: "purchased" }), ctx(b)); // 결정했으니 폴더에서 빠진다
    const res = await list.GET(new Request("http://localhost/api/products?folder=mustbuy"));
    const { products } = ProductListResponseSchema.parse(await res.json());
    expect(products.map((p) => p.id)).toEqual([a]);
    expect(products.map((p) => p.id)).not.toContain(c);
  });

  it("기기 분리 다른 기기의 상품은 mustBuy PATCH도 404", async () => {
    const { one } = await routes();
    const { body } = await addLink();
    cookieValue = randomUUID();
    expect((await one.PATCH(jsonReq("PATCH", { mustBuy: true }), ctx(body.product.id))).status).toBe(404);
  });

  it("TR-2 휴지통 상품의 mustBuy PATCH는 404", async () => {
    const { one } = await routes();
    const { body } = await addLink();
    await trashIt(body.product.id);
    expect((await one.PATCH(jsonReq("PATCH", { mustBuy: true }), ctx(body.product.id))).status).toBe(404);
  });
});

describe("TR GET·POST·DELETE /api/trash*", () => {
  it("TR-1·TR-3 삭제하면 /api/trash에 최근 삭제 순으로 나오고 /api/products에서는 빠진다", async () => {
    const { trash, list } = await routes();
    const a = (await addLink()).body.product.id as string;
    const b = (await addLink()).body.product.id as string;
    await trashIt(a);
    await new Promise((r) => setTimeout(r, 5));
    await trashIt(b);
    const t = ProductListResponseSchema.parse(await (await trash.GET(plain("GET"))).json());
    expect(t.products.map((p) => p.id)).toEqual([b, a]);
    expect(t.products.every((p) => p.deletedAt !== null)).toBe(true);
    const live = ProductListResponseSchema.parse(await (await list.GET(new Request("http://localhost/api/products"))).json());
    expect(live.products).toEqual([]);
  });

  it("TR-1 되돌리기 = POST /api/trash/:id/restore → 상품이 돌아온다(별·메모 그대로)", async () => {
    const { one, restore, list } = await routes();
    const { body } = await addLink();
    const id = body.product.id as string;
    await one.PATCH(jsonReq("PATCH", { mustBuy: true, mustBuyNote: "꼭" }), ctx(id));
    await trashIt(id);
    const res = await restore.POST(plain("POST"), ctx(id));
    expect(res.status).toBe(200);
    const { product } = ProductResponseSchema.parse(await res.json());
    expect(product).toMatchObject({ id, deletedAt: null, mustBuy: true, mustBuyNote: "꼭" });
    const live = ProductListResponseSchema.parse(await (await list.GET(new Request("http://localhost/api/products"))).json());
    expect(live.products.map((p) => p.id)).toEqual([id]);
  });

  it("TR-3 휴지통에 없는 상품(저장함 상품·없는 id)의 복원은 404", async () => {
    const { restore } = await routes();
    const { body } = await addLink();
    expect((await restore.POST(plain("POST"), ctx(body.product.id))).status).toBe(404);
    expect((await restore.POST(plain("POST"), ctx(randomUUID()))).status).toBe(404);
    expect((await restore.POST(plain("POST"), ctx("not-a-uuid"))).status).toBe(404);
  });

  it("TR-3 DELETE /api/trash/:id → 영구 삭제(썸네일도 함께), 저장함 상품은 404", async () => {
    const { trashOne, trash, image, list } = await routes();
    const shot = await addShot();
    const name = shot.imageUrl.split("/").pop()!;
    expect((await trashOne.DELETE(plain("DELETE"), ctx(shot.id))).status).toBe(404); // 아직 저장함
    await trashIt(shot.id);
    const res = await trashOne.DELETE(plain("DELETE"), ctx(shot.id));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect(ProductListResponseSchema.parse(await (await trash.GET(plain("GET"))).json()).products).toEqual([]);
    expect(ProductListResponseSchema.parse(await (await list.GET(new Request("http://localhost/api/products"))).json()).products).toEqual([]);
    const img = await image.GET(new Request(`http://localhost${shot.imageUrl}`), { params: Promise.resolve({ name }) });
    expect(img.status).toBe(404);
    expect((await trashOne.DELETE(plain("DELETE"), ctx(shot.id))).status).toBe(404);
  });

  it("TR-3 DELETE /api/trash → 휴지통 비우기, 지운 개수를 알려 주고 저장함은 그대로", async () => {
    const { trash, list } = await routes();
    const keep = (await addLink()).body.product.id as string;
    const a = (await addLink()).body.product.id as string;
    const b = (await addLink()).body.product.id as string;
    await trashIt(a);
    await trashIt(b);
    const res = await trash.DELETE(plain("DELETE"));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ removed: 2 });
    expect(ProductListResponseSchema.parse(await (await trash.GET(plain("GET"))).json()).products).toEqual([]);
    const live = ProductListResponseSchema.parse(await (await list.GET(new Request("http://localhost/api/products"))).json());
    expect(live.products.map((p) => p.id)).toEqual([keep]);
    expect(await (await trash.DELETE(plain("DELETE"))).json()).toEqual({ removed: 0 });
  });

  it("TR-5 휴지통에 있는 링크를 다시 담으면 201 {notice: 'restored'}, 휴지통에서 빠진다", async () => {
    const { trash } = await routes();
    const first = await addLink("https://www.musinsa.com/products/api-tr5");
    await trashIt(first.body.product.id);
    const again = await addLink("https://www.musinsa.com/products/api-tr5");
    expect(again.res.status).toBe(201);
    expect(again.body.notice).toBe("restored");
    expect(again.body.product.id).toBe(first.body.product.id);
    expect(ProductListResponseSchema.parse(await (await trash.GET(plain("GET"))).json()).products).toEqual([]);
  });

  it("기기 분리 다른 기기는 휴지통을 보거나 복원·영구 삭제·비우기를 할 수 없다", async () => {
    const { trash, trashOne, restore } = await routes();
    const { body } = await addLink();
    const id = body.product.id as string;
    await trashIt(id);
    const mine = cookieValue;

    cookieValue = randomUUID();
    expect(ProductListResponseSchema.parse(await (await trash.GET(plain("GET"))).json()).products).toEqual([]);
    expect((await restore.POST(plain("POST"), ctx(id))).status).toBe(404);
    expect((await trashOne.DELETE(plain("DELETE"), ctx(id))).status).toBe(404);
    expect(await (await trash.DELETE(plain("DELETE"))).json()).toEqual({ removed: 0 });

    cookieValue = mine;
    expect(ProductListResponseSchema.parse(await (await trash.GET(plain("GET"))).json()).products.map((p) => p.id)).toEqual([id]);
  });

  it("§4 sid가 없으면 휴지통 API는 모두 401", async () => {
    cookieValue = undefined;
    const { trash, trashOne, restore } = await routes();
    expect((await trash.GET(plain("GET"))).status).toBe(401);
    expect((await trash.DELETE(plain("DELETE"))).status).toBe(401);
    expect((await trashOne.DELETE(plain("DELETE"), ctx(randomUUID()))).status).toBe(401);
    expect((await restore.POST(plain("POST"), ctx(randomUUID()))).status).toBe(401);
  });

  it("§9 응답에 기기 코드가 들어 있지 않다", async () => {
    const { trash } = await routes();
    const shot = await addShot();
    await trashIt(shot.id);
    const text = await (await trash.GET(plain("GET"))).text();
    expect(text).not.toContain(cookieValue!);
  });
});
