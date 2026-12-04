import { describe, expect, it } from "vitest";
import type { Product } from "@/domain/product";
import { discountBadge, folderSummaries, sortForFolder, subcategoriesOf } from "@/lib/productView";

const base: Product = {
  id: "p",
  source: "musinsa",
  url: "https://www.musinsa.com/products/1",
  name: "니트",
  brand: null,
  imageUrl: null,
  price: 50000,
  originalPrice: null,
  currency: "KRW",
  category: { main: "상의", sub: "니트" },
  attributes: { season: [], color: null, formality: null, style_tags: [] },
  discount: { isOnSale: false, salePrice: null, endsAt: null, fetchedAt: "2026-12-01T00:00:00.000Z" },
  status: "saved",
  mustBuy: false,
  mustBuyNote: null,
  mustBuyAt: null,
  deletedAt: null,
  createdAt: "2026-12-01T00:00:00.000Z",
  updatedAt: "2026-12-01T00:00:00.000Z",
};
const p = (over: Partial<Product>): Product => ({ ...base, ...over });
const onSale = (endsAt: string | null, over: Partial<Product> = {}) =>
  p({ discount: { isOnSale: true, salePrice: 40000, endsAt, fetchedAt: base.discount.fetchedAt }, originalPrice: 50000, ...over });

describe("SAV-1 폴더 요약", () => {
  it("SAV-1 대분류별 N개 · 결정 대기 N개, 분류표 순서, 빈 폴더는 없음", () => {
    const list = [
      p({ id: "a", category: { main: "하의", sub: "데님" } }),
      p({ id: "b", status: "purchased" }),
      p({ id: "c" }),
      p({ id: "d", status: "dropped", category: { main: "하의", sub: "슬랙스" } }),
    ];
    const s = folderSummaries(list);
    expect(s.map((f) => [f.main, f.count, f.pending])).toEqual([
      ["상의", 2, 1],
      ["하의", 2, 1],
    ]);
  });

  it("SAV-1 휴지통 상품은 세지 않는다", () => {
    const s = folderSummaries([p({ id: "a" }), p({ id: "b", deletedAt: "2026-12-02T00:00:00.000Z" })]);
    expect(s[0]?.count).toBe(1);
  });

  it("SAV-1 모자이크 사진은 폴더 정렬 순서로 최대 3장(사진 없는 상품은 null)", () => {
    const list = [
      p({ id: "old", imageUrl: "o", createdAt: "2026-12-01T00:00:00.000Z" }),
      p({ id: "new", imageUrl: "n", createdAt: "2026-12-03T00:00:00.000Z" }),
      p({ id: "mid", imageUrl: null, createdAt: "2026-12-02T00:00:00.000Z" }),
      p({ id: "older", imageUrl: "x", createdAt: "2026-11-01T00:00:00.000Z" }),
    ];
    expect(folderSummaries(list)[0]?.covers.map((c) => c.imageUrl)).toEqual(["n", null, "o"]);
  });
});

describe("SAV-4 폴더 안 정렬", () => {
  it("SAV-4 무조건 살 것 → 결정 대기 → 최신순", () => {
    const list = [
      p({ id: "done-new", status: "purchased", createdAt: "2026-12-05T00:00:00.000Z" }),
      p({ id: "saved-old", createdAt: "2026-12-01T00:00:00.000Z" }),
      p({ id: "must", mustBuy: true, createdAt: "2026-11-01T00:00:00.000Z" }),
      p({ id: "saved-new", createdAt: "2026-12-04T00:00:00.000Z" }),
    ];
    expect(sortForFolder(list).map((x) => x.id)).toEqual(["must", "saved-new", "saved-old", "done-new"]);
  });

  it("SAV-4 소분류 칩은 분류표 순서로, 상품이 있는 것만", () => {
    const list = [p({ category: { main: "상의", sub: "셔츠" } }), p({ category: { main: "상의", sub: "니트" } })];
    expect(subcategoriesOf("상의", list)).toEqual(["니트", "셔츠"]);
  });
});

describe("CARD-2 할인 배지 (KST 달력 기준)", () => {
  const now = new Date("2026-12-04T03:00:00.000Z"); // KST 12/4 12:00

  it("CARD-2 종료일까지 N일 → 'N일 후 종료', 3일 이상은 강조 안 함", () => {
    expect(discountBadge(onSale("2026-12-09T14:59:59.000Z"), now)).toEqual({ text: "할인 5일 후 종료", urgent: false });
    expect(discountBadge(onSale("2026-12-07T14:59:59.000Z"), now)).toEqual({ text: "할인 3일 후 종료", urgent: false });
  });

  it("CARD-2 2일 이하는 강조, 오늘이면 '할인 오늘 종료'", () => {
    expect(discountBadge(onSale("2026-12-06T14:59:59.000Z"), now)).toEqual({ text: "할인 2일 후 종료", urgent: true });
    expect(discountBadge(onSale("2026-12-04T14:59:59.000Z"), now)).toEqual({ text: "할인 오늘 종료", urgent: true });
  });

  it("CARD-2 KST 자정 경계: UTC 15:00이 지나면 하루가 줄어든다", () => {
    const end = onSale("2026-12-06T14:59:59.000Z");
    expect(discountBadge(end, new Date("2026-12-04T14:59:00.000Z"))?.text).toBe("할인 2일 후 종료");
    expect(discountBadge(end, new Date("2026-12-04T15:00:00.000Z"))?.text).toBe("할인 1일 후 종료");
  });

  it("CARD-2 할인 중인데 종료일이 없으면 '할인 중 · 종료일 미정'", () => {
    expect(discountBadge(onSale(null), now)).toEqual({ text: "할인 중 · 종료일 미정", urgent: false });
  });

  it("CARD-2 이미 끝났거나, 할인이 아니거나, 결정한 상품은 배지 없음", () => {
    expect(discountBadge(onSale("2026-12-03T14:59:59.000Z"), now)).toBeNull();
    expect(discountBadge(p({}), now)).toBeNull();
    expect(discountBadge(onSale("2026-12-09T14:59:59.000Z", { status: "purchased" }), now)).toBeNull();
  });
});
