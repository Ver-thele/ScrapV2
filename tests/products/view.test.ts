import { describe, expect, it } from "vitest";
import type { Product } from "@/domain/product";
import { allSaved, discountBadge, discountPercent, folderCards, folderHref, folderSummaries, parseFolder, savedChips, sortForFolder, subcategoriesOf } from "@/lib/productView";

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

  it("CARD-2 종료일까지 N일 → 'N일 남음', 3일 이상은 강조 안 함", () => {
    expect(discountBadge(onSale("2026-12-09T14:59:59.000Z"), now)).toEqual({ text: "5일 남음", urgent: false });
    expect(discountBadge(onSale("2026-12-07T14:59:59.000Z"), now)).toEqual({ text: "3일 남음", urgent: false });
  });

  it("CARD-2 2일 이하는 강조, 오늘이면 '오늘 마감'", () => {
    expect(discountBadge(onSale("2026-12-06T14:59:59.000Z"), now)).toEqual({ text: "2일 남음", urgent: true });
    expect(discountBadge(onSale("2026-12-04T14:59:59.000Z"), now)).toEqual({ text: "오늘 마감", urgent: true });
  });

  it("CARD-2 KST 자정 경계: UTC 15:00이 지나면 하루가 줄어든다", () => {
    const end = onSale("2026-12-06T14:59:59.000Z");
    expect(discountBadge(end, new Date("2026-12-04T14:59:00.000Z"))?.text).toBe("2일 남음");
    expect(discountBadge(end, new Date("2026-12-04T15:00:00.000Z"))?.text).toBe("1일 남음");
  });

  it("CARD-2 할인 중인데 종료일이 없으면 '할인 중'", () => {
    expect(discountBadge(onSale(null), now)).toEqual({ text: "할인 중", urgent: false });
  });

  it("CARD-2 이미 끝났거나, 할인이 아니거나, 결정한 상품은 배지 없음", () => {
    expect(discountBadge(onSale("2026-12-03T14:59:59.000Z"), now)).toBeNull();
    expect(discountBadge(p({}), now)).toBeNull();
    expect(discountBadge(onSale("2026-12-09T14:59:59.000Z", { status: "purchased" }), now)).toBeNull();
  });
});

describe("SAV-1 저장함 칩 줄(M7)", () => {
  it("SAV-1 [전체] 다음에 상품이 있는 대분류만 분류표 순서로, 개수는 휴지통을 뺀다", () => {
    const list = [
      p({ id: "a", category: { main: "하의", sub: "데님" } }),
      p({ id: "b" }),
      p({ id: "c", status: "purchased" }),
      p({ id: "d", deletedAt: "2026-12-02T00:00:00.000Z" }),
    ];
    expect(savedChips(list).map((c) => [c.folder, c.label, c.count, c.href])).toEqual([
      ["all", "전체", 3, "/saved/all"],
      ["상의", "상의", 2, `/saved/${encodeURIComponent("상의")}`],
      ["하의", "하의", 1, `/saved/${encodeURIComponent("하의")}`],
    ]);
  });

  it("SAV-2 결정 대기인 무조건 살 것이 있으면 [전체] 바로 뒤에 무조건 살 것 칩(개수 = 결정 대기 별 상품)", () => {
    const list = [p({ id: "a", mustBuy: true }), p({ id: "b", mustBuy: true, status: "purchased" }), p({ id: "c" })];
    const chips = savedChips(list);
    expect(chips.map((c) => c.folder)).toEqual(["all", "mustbuy", "상의"]);
    expect(chips[1]).toMatchObject({ label: "무조건 살 것", count: 1, href: "/saved/mustbuy" });
  });

  it("SAV-2 별 켠 결정 대기 상품이 없으면 무조건 살 것 칩도 없다", () => {
    expect(savedChips([p({ id: "a", mustBuy: true, status: "dropped" })]).map((c) => c.folder)).toEqual(["all", "상의"]);
  });

  it("SAV-1 상품이 없으면 [전체 0]만", () => {
    expect(savedChips([]).map((c) => [c.folder, c.count])).toEqual([["all", 0]]);
  });

  it("SAV-1 [전체] 그리드는 휴지통을 빼고 SAV-4 정렬(무조건 살 것 → 결정 대기 → 최신순)", () => {
    const list = [
      p({ id: "old", createdAt: "2026-11-01T00:00:00.000Z" }),
      p({ id: "new", createdAt: "2026-12-05T00:00:00.000Z", category: { main: "하의", sub: "데님" } }),
      p({ id: "star", mustBuy: true, createdAt: "2026-10-01T00:00:00.000Z" }),
      p({ id: "gone", deletedAt: "2026-12-02T00:00:00.000Z" }),
    ];
    expect(allSaved(list).map((x) => x.id)).toEqual(["star", "new", "old"]);
  });
});

describe("CARD-1 할인율", () => {
  const sale = (salePrice: number, originalPrice: number | null) =>
    p({ discount: { isOnSale: true, salePrice, endsAt: null, fetchedAt: base.discount.fetchedAt }, originalPrice });

  it("CARD-1 할인 중이고 정가가 더 비싸면 반올림한 할인율", () => {
    expect(discountPercent(sale(40000, 50000))).toBe(20);
    expect(discountPercent(sale(19900, 30000))).toBe(34);
  });

  it("CARD-1 할인이 아니거나, 정가가 없거나, 정가가 같거나 싸면 null", () => {
    expect(discountPercent(p({ originalPrice: 60000 }))).toBeNull();
    expect(discountPercent(sale(40000, null))).toBeNull();
    expect(discountPercent(sale(40000, 40000))).toBeNull();
    expect(discountPercent(sale(40000, 30000))).toBeNull();
  });

  it("CARD-1 1% 미만으로 반올림되면 null", () => {
    expect(discountPercent(sale(40000, 40100))).toBeNull();
  });
});

describe("SAV-7 메인 폴더 카드(M9)", () => {
  const ids = (list: readonly Product[]) => list.map((x) => x.id);

  it("SAV-7 폴더 카드 순서: 무조건 살 것 → 전체 → 대분류(분류표 순서)", () => {
    const list = [
      p({ id: "a", category: { main: "신발", sub: "스니커즈" } }),
      p({ id: "b", mustBuy: true }),
      p({ id: "c", category: { main: "하의", sub: "데님" } }),
    ];
    expect(folderCards(list).map((c) => [c.folder, c.label, c.href])).toEqual([
      ["mustbuy", "무조건 살 것", "/saved/mustbuy"],
      ["all", "전체", "/saved/all"],
      ["상의", "상의", folderHref("상의")],
      ["하의", "하의", folderHref("하의")],
      ["신발", "신발", folderHref("신발")],
    ]);
  });

  it("SAV-7 개수는 휴지통을 뺀 전부, pending은 결정 대기", () => {
    const list = [
      p({ id: "a" }),
      p({ id: "b", status: "purchased" }),
      p({ id: "c", status: "dropped" }),
      p({ id: "d", deletedAt: "2026-12-02T00:00:00.000Z" }),
    ];
    const cards = folderCards(list);
    expect(cards.find((c) => c.folder === "all")).toMatchObject({ count: 3, pending: 1 });
    expect(cards.find((c) => c.folder === "상의")).toMatchObject({ count: 3, pending: 1 });
  });

  it("SAV-7 모자이크는 SAV-4 정렬 앞 4개, 휴지통 제외", () => {
    const list = [
      p({ id: "old", createdAt: "2026-11-01T00:00:00.000Z" }),
      p({ id: "done", status: "purchased", createdAt: "2026-12-05T00:00:00.000Z" }),
      p({ id: "new", createdAt: "2026-12-04T00:00:00.000Z" }),
      p({ id: "star", mustBuy: true, createdAt: "2026-10-01T00:00:00.000Z" }),
      p({ id: "mid", createdAt: "2026-11-15T00:00:00.000Z" }),
      p({ id: "gone", deletedAt: "2026-12-02T00:00:00.000Z", createdAt: "2026-12-06T00:00:00.000Z" }),
    ];
    const all = folderCards(list).find((c) => c.folder === "all")!;
    expect(ids(all.preview)).toEqual(["star", "new", "mid", "old"]);
    const must = folderCards(list).find((c) => c.folder === "mustbuy")!;
    expect(must).toMatchObject({ count: 1 });
    expect(ids(must.preview)).toEqual(["star"]);
  });

  it("SAV-7 결정 대기 별 상품이 없으면 무조건 살 것 카드가 없다", () => {
    expect(folderCards([p({ id: "a", mustBuy: true, status: "purchased" })]).map((c) => c.folder)).toEqual(["all", "상의"]);
  });

  it("SAV-7 빈 목록이면 카드가 없다", () => {
    expect(folderCards([])).toEqual([]);
    expect(folderCards([p({ deletedAt: "2026-12-02T00:00:00.000Z" })])).toEqual([]);
  });

  it("SAV-1 전체 칩과 /saved/all 경로", () => {
    expect(parseFolder("all")).toBe("all");
    expect(folderHref("all")).toBe("/saved/all");
  });
});
