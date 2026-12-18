import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import type { ExtractedProduct } from "@/domain/product";
import { ProductSchema } from "@/domain/product";
import type { Extractor } from "@/server/extractor/types";
import { createMockExtractor } from "@/server/extractor/mockExtractor";
import {
  createProductService,
  LIMIT_MESSAGE,
  LimitExceededError,
  NeedsPageError,
  NotFoundError,
  UserInputError,
  type ProductService,
} from "@/server/products/service";
import { createMemoryRepo } from "@/server/repo/memory";
import type { Repo } from "@/server/repo/types";

const T0 = new Date("2026-12-04T03:00:00.000Z"); // KST 12/4 12:00
const PNG = new Uint8Array([1, 2, 3]);

let repo: Repo;
let now: Date;
let device: string;
let calls: { link: string[]; page: string[]; shot: number; discount: string[] };
let nextDiscount: ExtractedProduct["discount"] | null;
let service: ProductService;

/** mock 분석기를 감싸 호출을 센다. */
function countingExtractor(saveImage?: (webp: Uint8Array) => Promise<string>): Extractor {
  const inner = createMockExtractor(() => now, saveImage);
  return {
    async extractFromLink(url) {
      calls.link.push(url);
      return inner.extractFromLink(url);
    },
    async extractFromPage(input) {
      calls.page.push(input.finalUrl);
      return inner.extractFromPage(input);
    },
    async extractFromScreenshot(input) {
      calls.shot += 1;
      const p = await inner.extractFromScreenshot(input);
      // mock은 썸네일을 sharp로 만들므로 가짜 바이트면 썸네일이 없다 → 여기서 직접 저장해 경로를 확인한다
      if (!p.imagePath && saveImage) p.imagePath = await saveImage(new Uint8Array([9, 9]));
      return p;
    },
    async fetchDiscount(url) {
      calls.discount.push(url);
      return nextDiscount ?? inner.fetchDiscount(url);
    },
  };
}

function make(limits = { perDevice: 40, global: 400 }) {
  return createProductService({
    repo,
    makeExtractor: (_deviceId, saveImage) => countingExtractor(saveImage),
    limits,
    now: () => now,
  });
}

beforeEach(async () => {
  repo = createMemoryRepo();
  now = T0;
  device = randomUUID();
  await repo.devices.ensure(device);
  calls = { link: [], page: [], shot: 0, discount: [] };
  nextDiscount = null;
  service = make();
});

/** mock 카탈로그에서 할인 중인 상품이 나오는 링크를 찾는다. */
async function onSaleLink(): Promise<string> {
  const probe = createMockExtractor(() => now);
  for (let i = 0; i < 100; i++) {
    const url = `https://www.musinsa.com/products/sale${i}`;
    if ((await probe.extractFromLink(url)).discount.isOnSale) return url;
  }
  throw new Error("할인 상품 링크를 못 찾음");
}
async function notOnSaleLink(): Promise<string> {
  const probe = createMockExtractor(() => now);
  for (let i = 0; i < 100; i++) {
    const url = `https://www.musinsa.com/products/full${i}`;
    if (!(await probe.extractFromLink(url)).discount.isOnSale) return url;
  }
  throw new Error("정가 상품 링크를 못 찾음");
}

describe("§9 POST /api/products — 링크", () => {
  it("§9 링크를 담으면 분석해 저장하고 결정 대기 상품을 돌려준다", async () => {
    const { product, notice } = await service.addFromLink(device, "https://www.musinsa.com/products/1");
    expect(ProductSchema.parse(product)).toEqual(product);
    expect(product.status).toBe("saved");
    expect(notice).toBeUndefined();
    expect(await repo.products.list(device)).toHaveLength(1);
  });

  it("§9 앞뒤 공백은 지우고, http(s)가 아닌 링크는 거절", async () => {
    const { product } = await service.addFromLink(device, "  https://www.musinsa.com/products/2  ");
    expect(product.url).toBe("https://www.musinsa.com/products/2");
    await expect(service.addFromLink(device, "javascript:alert(1)")).rejects.toBeInstanceOf(UserInputError);
    await expect(service.addFromLink(device, "그냥 글자")).rejects.toBeInstanceOf(UserInputError);
  });

  it("EXT-1 쿠팡·네이버 쇼핑 링크는 분석하지 않고 스크린샷 안내, 분석 횟수도 쓰지 않는다", async () => {
    const coupang = service.addFromLink(device, "https://www.coupang.com/vp/products/7334465350");
    await expect(coupang).rejects.toBeInstanceOf(UserInputError);
    await expect(coupang).rejects.toThrow("쿠팡은 링크로 불러올 수 없어요. 상품 화면을 스크린샷으로 추가해 주세요.");
    await expect(service.addFromLink(device, "https://smartstore.naver.com/a/products/1")).rejects.toThrow("네이버 쇼핑은 링크로");
    expect(calls.link).toEqual([]);
    expect(await repo.analysis.countSince(device, "2026-12-03T15:00:00.000Z")).toBe(0);
    expect(await repo.products.list(device)).toHaveLength(0);
  });

  it("PAGE-1 EXT-1 거절은 NeedsPageError(code needs_page)", async () => {
    const err = await service.addFromLink(device, "https://www.coupang.com/vp/products/1").catch((e: unknown) => e);
    expect(err).toBeInstanceOf(NeedsPageError);
    expect((err as NeedsPageError).code).toBe("needs_page");
  });

  it("PAGE-2 기기에서 읽은 페이지가 있으면 쿠팡도 그 HTML로 분석하고 한 번으로 센다", async () => {
    const page = { finalUrl: "https://m.coupang.com/vm/products/1", html: "<title>x</title>" };
    const { product } = await service.addFromLink(device, "https://link.coupang.com/a/abc", page);
    expect(product.url).toBe("https://link.coupang.com/a/abc");
    expect(calls.page).toEqual(["https://m.coupang.com/vm/products/1"]);
    expect(calls.link).toEqual([]);
    expect(await repo.analysis.countSince(device, "2026-12-03T15:00:00.000Z")).toBe(1);
  });

  it("TR-5 같은 링크를 다시 담으면 기존 상품과 duplicate, 분석은 다시 하지 않는다", async () => {
    const url = "https://www.29cm.co.kr/products/9";
    const first = await service.addFromLink(device, url);
    const again = await service.addFromLink(device, url);
    expect(again.notice).toBe("duplicate");
    expect(again.product.id).toBe(first.product.id);
    expect(calls.link).toEqual([url]);
  });

  it("TR-5 휴지통에 있는 같은 링크는 다시 분석하지 않고 복원(restored)", async () => {
    const url = "https://www.29cm.co.kr/products/10";
    const first = await service.addFromLink(device, url);
    await service.moveToTrash(device, first.product.id);
    const again = await service.addFromLink(device, url);
    expect(again.notice).toBe("restored");
    expect(again.product.id).toBe(first.product.id);
    expect(again.product.deletedAt).toBeNull();
    expect(calls.link).toEqual([url]);
  });

  it("TR-5 동시에 같은 링크를 담아도 한 줄만 남고 둘 다 성공", async () => {
    const url = "https://www.musinsa.com/products/race";
    const [a, b] = await Promise.all([service.addFromLink(device, url), service.addFromLink(device, url)]);
    expect(a.product.id).toBe(b.product.id);
    expect(await repo.products.list(device)).toHaveLength(1);
  });
});

describe("§9 POST /api/products — 스크린샷", () => {
  it("§6 스크린샷 썸네일은 이 기기 폴더에 저장되고, 화면 주소는 /api/images/<uuid>.webp", async () => {
    const { product } = await service.addFromScreenshot(device, { filename: "a.png", mimeType: "image/png", data: PNG });
    expect(product.source).toBe("screenshot");
    expect(product.url).toBeNull();
    expect(product.imageUrl).toMatch(/^\/api\/images\/[0-9a-f-]{36}\.webp$/);
    const name = product.imageUrl!.split("/").pop()!;
    expect(await repo.images.read(device, name)).not.toBeNull();
  });

  it("§6 저장에 실패하면 올린 썸네일을 지운다", async () => {
    const saved: string[] = [];
    const broken: Repo = {
      ...repo,
      images: {
        ...repo.images,
        save: async (d, w) => {
          const p = await repo.images.save(d, w);
          saved.push(p);
          return p;
        },
      },
      products: { ...repo.products, insert: async () => Promise.reject(new Error("db down")) },
    };
    const s = createProductService({
      repo: broken,
      makeExtractor: (_d, save) => countingExtractor(save),
      limits: { perDevice: 40, global: 400 },
      now: () => now,
    });
    await expect(s.addFromScreenshot(device, { filename: "a.png", mimeType: "image/png", data: PNG })).rejects.toThrow();
    expect(saved).toHaveLength(1);
    expect(await repo.images.read(device, saved[0]!.split("/")[1]!)).toBeNull();
  });
});

describe("§6 분석 횟수 제한", () => {
  it(`§6 기기당 하루 한도를 넘으면 모델을 부르지 않고 "${LIMIT_MESSAGE}"`, async () => {
    service = make({ perDevice: 2, global: 400 });
    await service.addFromLink(device, "https://www.musinsa.com/products/a");
    await service.addFromLink(device, "https://www.musinsa.com/products/b");
    const err = await service.addFromLink(device, "https://www.musinsa.com/products/c").catch((e) => e);
    expect(err).toBeInstanceOf(LimitExceededError);
    expect(err.message).toBe(LIMIT_MESSAGE);
    expect(calls.link).toHaveLength(2);
  });

  it("§6 전체 하루 한도는 모든 기기 합계", async () => {
    service = make({ perDevice: 40, global: 2 });
    const other = randomUUID();
    await repo.devices.ensure(other);
    await service.addFromLink(other, "https://www.musinsa.com/products/a");
    await service.addFromLink(other, "https://www.musinsa.com/products/b");
    await expect(service.addFromLink(device, "https://www.musinsa.com/products/c")).rejects.toBeInstanceOf(LimitExceededError);
  });

  it("§6 실패한 분석도 한 번으로 센다", async () => {
    const failing = createProductService({
      repo,
      makeExtractor: () => ({
        extractFromLink: async () => Promise.reject(new Error("모델 오류")),
        extractFromPage: async () => Promise.reject(new Error("모델 오류")),
        extractFromScreenshot: async () => Promise.reject(new Error("모델 오류")),
        fetchDiscount: async () => Promise.reject(new Error("모델 오류")),
      }),
      limits: { perDevice: 1, global: 400 },
      now: () => now,
    });
    await expect(failing.addFromLink(device, "https://www.musinsa.com/products/f")).rejects.toThrow();
    await expect(failing.addFromLink(device, "https://www.musinsa.com/products/g")).rejects.toBeInstanceOf(
      LimitExceededError,
    );
  });

  it("§6 분석 전 형식 오류는 세지 않는다", async () => {
    service = make({ perDevice: 1, global: 400 });
    await expect(service.addFromLink(device, "https://")).rejects.toThrow(); // 분석 전 형식 오류는 세지 않음
    await expect(
      service.addFromScreenshot(device, { filename: "a.bmp", mimeType: "image/bmp", data: PNG }),
    ).rejects.toBeInstanceOf(UserInputError); // 형식 오류도 분석 전
    expect(await repo.analysis.countSince(device, "2026-12-03T15:00:00.000Z")).toBe(0);
  });

  it("§6 중복·복원은 분석하지 않으므로 세지 않는다", async () => {
    service = make({ perDevice: 1, global: 400 });
    const url = "https://www.musinsa.com/products/dup";
    await service.addFromLink(device, url);
    await expect(service.addFromLink(device, url)).resolves.toMatchObject({ notice: "duplicate" });
  });

  it("§6 KST 자정(UTC 15:00)이 지나면 횟수가 초기화된다", async () => {
    service = make({ perDevice: 1, global: 400 });
    now = new Date("2026-12-04T14:59:00.000Z"); // KST 12/4 23:59
    await service.addFromLink(device, "https://www.musinsa.com/products/n1");
    await expect(service.addFromLink(device, "https://www.musinsa.com/products/n2")).rejects.toBeInstanceOf(
      LimitExceededError,
    );
    now = new Date("2026-12-04T15:00:00.000Z"); // KST 12/5 00:00
    await expect(service.addFromLink(device, "https://www.musinsa.com/products/n3")).resolves.toBeDefined();
  });
});

describe("CARD-3 상태", () => {
  it("CARD-3 샀어요 → 되돌리기, 포기했어요", async () => {
    const { product } = await service.addFromLink(device, "https://www.musinsa.com/products/s");
    expect((await service.setStatus(device, product.id, "purchased")).status).toBe("purchased");
    expect((await service.setStatus(device, product.id, "saved")).status).toBe("saved");
    expect((await service.setStatus(device, product.id, "dropped")).status).toBe("dropped");
  });

  it("§9 다른 기기·휴지통·없는 상품은 NotFoundError", async () => {
    const { product } = await service.addFromLink(device, "https://www.musinsa.com/products/nf");
    const other = randomUUID();
    await expect(service.setStatus(other, product.id, "purchased")).rejects.toBeInstanceOf(NotFoundError);
    await expect(service.setStatus(device, randomUUID(), "purchased")).rejects.toBeInstanceOf(NotFoundError);
    await service.moveToTrash(device, product.id);
    await expect(service.setStatus(device, product.id, "purchased")).rejects.toBeInstanceOf(NotFoundError);
  });
});

describe("CARD-4 할인 새로고침", () => {
  it("CARD-4 링크 상품은 할인 정보를 다시 가져온다", async () => {
    const { product } = await service.addFromLink(device, "https://www.musinsa.com/products/r");
    now = new Date("2026-12-04T05:00:00.000Z");
    const p = await service.refreshDiscount(device, product.id);
    expect(p.discount.fetchedAt).toBe(now.toISOString());
    expect(calls.discount).toEqual(["https://www.musinsa.com/products/r"]);
  });

  it("CARD-4 스크린샷 상품은 모델을 부르지 않고 안내 문장", async () => {
    const { product } = await service.addFromScreenshot(device, { filename: "a.png", mimeType: "image/png", data: PNG });
    const err = await service.refreshDiscount(device, product.id).catch((e) => e);
    expect(err).toBeInstanceOf(UserInputError);
    expect(err.message).toBe("링크로 담은 상품만 할인을 다시 확인할 수 있어요");
    expect(calls.discount).toHaveLength(0);
  });

  it("CARD-5 새로고침 결과에 종료일이 없으면 직접 넣은 미래 종료일을 유지한다", async () => {
    const { product } = await service.addFromLink(device, await onSaleLink());
    await service.setDiscountEnd(device, product.id, "2026-12-20");
    nextDiscount = { isOnSale: true, salePrice: 50000, endsAt: null, fetchedAt: now.toISOString() };
    const p = await service.refreshDiscount(device, product.id);
    expect(p.discount.endsAt).toBe("2026-12-20T14:59:59.000Z");
    expect(p.discount.salePrice).toBe(50000);
  });

  it("CARD-5 새로고침 결과가 할인 아님이면 종료일도 지운다", async () => {
    const { product } = await service.addFromLink(device, await onSaleLink());
    await service.setDiscountEnd(device, product.id, "2026-12-20");
    nextDiscount = { isOnSale: false, salePrice: null, endsAt: null, fetchedAt: now.toISOString() };
    const p = await service.refreshDiscount(device, product.id);
    expect(p.discount.isOnSale).toBe(false);
    expect(p.discount.endsAt).toBeNull();
  });
});

describe("CARD-5 종료일 입력", () => {
  it("CARD-5 그날 23:59:59 KST로 저장, null이면 미정으로", async () => {
    const { product } = await service.addFromLink(device, await onSaleLink());
    expect((await service.setDiscountEnd(device, product.id, "2026-12-09")).discount.endsAt).toBe("2026-12-09T14:59:59.000Z");
    expect((await service.setDiscountEnd(device, product.id, null)).discount.endsAt).toBeNull();
  });

  it("CARD-5 오늘(KST)은 되고, 어제·없는 날짜·형식 오류는 거절", async () => {
    const { product } = await service.addFromLink(device, await onSaleLink());
    await expect(service.setDiscountEnd(device, product.id, "2026-12-04")).resolves.toBeDefined();
    await expect(service.setDiscountEnd(device, product.id, "2026-12-03")).rejects.toBeInstanceOf(UserInputError);
    await expect(service.setDiscountEnd(device, product.id, "2026-02-31")).rejects.toBeInstanceOf(UserInputError);
    await expect(service.setDiscountEnd(device, product.id, "12/9")).rejects.toBeInstanceOf(UserInputError);
  });

  it("CARD-5 할인 중이 아니거나 이미 결정한 상품은 거절", async () => {
    const full = await service.addFromLink(device, await notOnSaleLink());
    await expect(service.setDiscountEnd(device, full.product.id, "2026-12-09")).rejects.toBeInstanceOf(UserInputError);
    const sale = await service.addFromLink(device, await onSaleLink());
    await service.setStatus(device, sale.product.id, "purchased");
    await expect(service.setDiscountEnd(device, sale.product.id, "2026-12-09")).rejects.toBeInstanceOf(UserInputError);
  });
});

describe("§9 DELETE — 휴지통으로", () => {
  it("§9 deleted_at을 채우고 저장함 목록에서 빠진다", async () => {
    const { product } = await service.addFromLink(device, "https://www.musinsa.com/products/del");
    const trashed = await service.moveToTrash(device, product.id);
    expect(trashed.deletedAt).toBe(now.toISOString());
    expect(await service.list(device)).toEqual([]);
    await expect(service.moveToTrash(device, product.id)).rejects.toBeInstanceOf(NotFoundError);
  });
});
