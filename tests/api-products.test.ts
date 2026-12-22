import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { AddProductResponseSchema, ProductListResponseSchema, ProductResponseSchema } from "@/domain/product";

let cookieValue: string | undefined;

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (name === "sid" && cookieValue !== undefined ? { name, value: cookieValue } : undefined),
  }),
}));

let png: Uint8Array<ArrayBuffer>;
beforeAll(async () => {
  png = new Uint8Array(await sharp({ create: { width: 40, height: 40, channels: 3, background: "#ff0000" } }).png().toBuffer());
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
  image: await import("@/app/api/images/[name]/route"),
});

const jsonReq = (method: string, body: unknown) =>
  new Request("http://localhost/api/products", {
    method,
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
const ctx = (id: string) => ({ params: Promise.resolve({ id }) });

async function addLink(url = `https://www.musinsa.com/products/${Math.random()}`) {
  const { list } = await routes();
  const res = await list.POST(jsonReq("POST", { url }));
  return { res, body: await res.json() };
}

describe("§9 /api/products", () => {
  it("§6 분석하는 라우트는 maxDuration = 300", async () => {
    const { list, one } = await routes();
    expect(list.maxDuration).toBe(300);
    expect(one.maxDuration).toBe(300);
  });

  it("§9 POST JSON {url} → 201 {product}", async () => {
    const { res, body } = await addLink("https://www.29cm.co.kr/products/1");
    expect(res.status).toBe(201);
    const parsed = AddProductResponseSchema.parse(body);
    expect(parsed.product.source).toBe("29cm");
    expect(parsed.notice).toBeUndefined();
  });

  it("TR-5 POST 같은 링크 → 201 {product, notice: 'duplicate'}", async () => {
    await addLink("https://www.musinsa.com/products/dup");
    const { res, body } = await addLink("https://www.musinsa.com/products/dup");
    expect(res.status).toBe(201);
    expect(body.notice).toBe("duplicate");
  });

  it("§9 POST multipart file → 201, 썸네일은 /api/images로 받고 기기 코드는 응답에 없다", async () => {
    const { list, image } = await routes();
    const fd = new FormData();
    fd.append("file", new File([png], "shot.png", { type: "image/png" }));
    const res = await list.POST(new Request("http://localhost/api/products", { method: "POST", body: fd }));
    expect(res.status).toBe(201);
    const text = await res.text();
    expect(text).not.toContain(cookieValue!);
    const { product } = AddProductResponseSchema.parse(JSON.parse(text));
    expect(product.source).toBe("screenshot");
    const name = product.imageUrl!.split("/").pop()!;

    const img = await image.GET(new Request(`http://localhost${product.imageUrl}`), { params: Promise.resolve({ name }) });
    expect(img.status).toBe(200);
    expect(img.headers.get("content-type")).toBe("image/webp");
    expect(img.headers.get("cache-control")).toBe("private, max-age=31536000, immutable");

    cookieValue = randomUUID(); // 다른 기기
    const other = await image.GET(new Request(`http://localhost${product.imageUrl}`), { params: Promise.resolve({ name }) });
    expect(other.status).toBe(404);
  });

  it("§9 POST 형식 오류는 400과 한국어 문장", async () => {
    const { list } = await routes();
    const noFile = await list.POST(new Request("http://localhost/api/products", { method: "POST", body: new FormData() }));
    expect(noFile.status).toBe(400);
    expect(typeof (await noFile.json()).error).toBe("string");
    const bad = await list.POST(jsonReq("POST", { url: "그냥 글자" }));
    expect(bad.status).toBe(400);
    const notJson = await list.POST(
      new Request("http://localhost/api/products", { method: "POST", headers: { "content-type": "application/json" }, body: "{" }),
    );
    expect(notJson.status).toBe(400);
  });

  it("§6 횟수를 넘으면 429와 SPEC 문장", async () => {
    vi.stubEnv("LIMIT_PER_DEVICE", "1");
    await addLink();
    const { res, body } = await addLink();
    expect(res.status).toBe(429);
    expect(body.error).toBe("오늘 분석 횟수를 다 썼어요. 내일 다시 시도해 주세요.");
  });

  it("§9 GET → 이 기기 상품만, folder·sub로 거른다", async () => {
    const { list } = await routes();
    await addLink();
    await addLink();
    const all = ProductListResponseSchema.parse(await (await list.GET(new Request("http://localhost/api/products"))).json());
    expect(all.products).toHaveLength(2);
    const main = all.products[0]!.category.main;
    const inFolder = ProductListResponseSchema.parse(
      await (await list.GET(new Request(`http://localhost/api/products?folder=${encodeURIComponent(main)}`))).json(),
    );
    expect(inFolder.products.every((p) => p.category.main === main)).toBe(true);
    const bad = await list.GET(new Request("http://localhost/api/products?folder=없는폴더"));
    expect(bad.status).toBe(400);

    cookieValue = randomUUID();
    const mine = ProductListResponseSchema.parse(await (await list.GET(new Request("http://localhost/api/products"))).json());
    expect(mine.products).toEqual([]);
  });

  it("CARD-3 PATCH {status} → 샀어요, 되돌리기", async () => {
    const { one } = await routes();
    const { body } = await addLink();
    const id = body.product.id;
    const bought = await one.PATCH(jsonReq("PATCH", { status: "purchased" }), ctx(id));
    expect(ProductResponseSchema.parse(await bought.json()).product.status).toBe("purchased");
    const back = await one.PATCH(jsonReq("PATCH", { status: "saved" }), ctx(id));
    expect((await back.json()).product.status).toBe("saved");
  });

  it("CARD-4 PATCH {refreshDiscount} 스크린샷 상품 → 400 안내 문장", async () => {
    const { list, one } = await routes();
    const fd = new FormData();
    fd.append("file", new File([png], "shot.png", { type: "image/png" }));
    const { product } = await (await list.POST(new Request("http://localhost/api/products", { method: "POST", body: fd }))).json();
    const res = await one.PATCH(jsonReq("PATCH", { refreshDiscount: true }), ctx(product.id));
    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe("링크로 담은 상품만 할인을 다시 확인할 수 있어요");
  });

  it("CARD-7 PATCH {url} 스크린샷 상품에 링크를 넣으면 200, 출처가 주소를 따른다. 이상한 주소는 400", async () => {
    const { list, one } = await routes();
    const fd = new FormData();
    fd.append("file", new File([png], "shot.png", { type: "image/png" }));
    const { product } = await (await list.POST(new Request("http://localhost/api/products", { method: "POST", body: fd }))).json();
    const ok = await one.PATCH(jsonReq("PATCH", { url: "https://www.wconcept.co.kr/Product/1" }), ctx(product.id));
    expect(ok.status).toBe(200);
    expect(ProductResponseSchema.parse(await ok.json()).product).toMatchObject({
      url: "https://www.wconcept.co.kr/Product/1",
      source: "wconcept",
    });
    const bad = await one.PATCH(jsonReq("PATCH", { url: "그냥 글자" }), ctx(product.id));
    expect(bad.status).toBe(400);
    expect(typeof (await bad.json()).error).toBe("string");
    cookieValue = randomUUID();
    expect((await one.PATCH(jsonReq("PATCH", { url: "https://www.musinsa.com/products/2" }), ctx(product.id))).status).toBe(404);
  });

  it("§9 PATCH 알 수 없는 본문은 400", async () => {
    const { one } = await routes();
    const { body } = await addLink();
    const res = await one.PATCH(jsonReq("PATCH", { status: "sold" }), ctx(body.product.id));
    expect(res.status).toBe(400);
  });

  it("§9 DELETE → 휴지통으로(목록에서 빠짐), 다시 지우면 404", async () => {
    const { list, one } = await routes();
    const { body } = await addLink();
    const id = body.product.id;
    const del = await one.DELETE(new Request("http://localhost"), ctx(id));
    expect(del.status).toBe(200);
    expect((await del.json()).product.deletedAt).not.toBeNull();
    const after = await (await list.GET(new Request("http://localhost/api/products"))).json();
    expect(after.products).toEqual([]);
    expect((await one.DELETE(new Request("http://localhost"), ctx(id))).status).toBe(404);
  });

  it("기기 분리 다른 기기의 상품은 PATCH·DELETE 모두 404", async () => {
    const { one } = await routes();
    const { body } = await addLink();
    cookieValue = randomUUID();
    expect((await one.PATCH(jsonReq("PATCH", { status: "purchased" }), ctx(body.product.id))).status).toBe(404);
    expect((await one.DELETE(new Request("http://localhost"), ctx(body.product.id))).status).toBe(404);
  });

  it("§9 알 수 없는 오류는 일반 문장만(내부 메시지 노출 없음)", async () => {
    const { errorResponse } = await import("@/server/http");
    const res = errorResponse(new Error("secret internal detail sk-ant-xxx"), "test");
    expect(res.status).toBe(500);
    const body = await res.json();
    expect(JSON.stringify(body)).not.toContain("secret");
    expect(typeof body.error).toBe("string");
  });

  it("§4 sid가 없으면 401", async () => {
    cookieValue = undefined;
    const { list } = await routes();
    expect((await list.GET(new Request("http://localhost/api/products"))).status).toBe(401);
  });
});

describe("PAGE 안드로이드 앱이 기기에서 읽은 페이지로 담기 (SPEC §14)", () => {
  const PAGE_HTML = `<html><head><title>쿠팡 상품</title><meta property="og:title" content="울 블렌드 코트"></head>
    <body>울 블렌드 코트 129,000원 ${"상품 설명 ".repeat(40)}</body></html>`;
  const page = (over: Record<string, unknown> = {}) => ({ finalUrl: "https://m.coupang.com/vm/products/1", html: PAGE_HTML, ...over });

  it("PAGE-1 쿠팡 링크만 보내면 400 + code needs_page, 분석 횟수를 쓰지 않는다", async () => {
    vi.stubEnv("LIMIT_PER_DEVICE", "1");
    const { res, body } = await addLink("https://www.coupang.com/vp/products/1");
    expect(res.status).toBe(400);
    expect(body).toEqual({ error: "쿠팡은 링크로 불러올 수 없어요. 상품 화면을 스크린샷으로 추가해 주세요.", code: "needs_page" });
    const after = await addLink();
    expect(after.res.status).toBe(201);
  });

  it("PAGE-2 page와 함께 보내면 201, 링크는 공유한 주소 그대로", async () => {
    const { list } = await routes();
    const res = await list.POST(jsonReq("POST", { url: "https://link.coupang.com/a/abc", page: page() }));
    expect(res.status).toBe(201);
    const { product } = AddProductResponseSchema.parse(await res.json());
    expect(product.url).toBe("https://link.coupang.com/a/abc");
    expect(product.source).toBe("coupang"); // M8 출처 쿠팡
  });

  it("PAGE-3 같은 링크가 휴지통에 있으면 page가 있어도 다시 분석하지 않고 복원", async () => {
    const { list, one } = await routes();
    const url = "https://www.coupang.com/vp/products/2";
    const first = AddProductResponseSchema.parse(await (await list.POST(jsonReq("POST", { url, page: page() }))).json());
    await one.DELETE(new Request(`http://localhost/api/products/${first.product.id}`, { method: "DELETE" }), ctx(first.product.id));
    const again = await list.POST(jsonReq("POST", { url, page: page() }));
    expect((await again.json()).notice).toBe("restored");
  });

  it("PAGE-4 page.html이 500KB를 넘거나 finalUrl이 http(s)가 아니면 400", async () => {
    const { list } = await routes();
    const big = await list.POST(jsonReq("POST", { url: "https://www.coupang.com/vp/products/3", page: page({ html: "가".repeat(500_001) }) }));
    expect(big.status).toBe(400);
    const bad = await list.POST(jsonReq("POST", { url: "https://www.coupang.com/vp/products/3", page: page({ finalUrl: "javascript:alert(1)" }) }));
    expect(bad.status).toBe(400);
  });
});
