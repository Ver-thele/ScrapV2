import { describe, expect, it } from "vitest";
import type { Product } from "@/domain/product";
import { isTrashExpired, TRASH_DAYS, trashCutoffIso, trashDaysLeft } from "@/lib/trash";
import {
  filterInFolder,
  folderFromParam,
  folderSummaries,
  mustBuyFolder,
  parseFolder,
  sortForFolder,
  trashEntry,
} from "@/lib/productView";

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

describe("SAV-2 무조건 살 것 폴더", () => {
  it("SAV-2 결정 대기인 무조건 살 것이 있으면 폴더를 만든다(카테고리 무관, 개수·사진)", () => {
    const list = [
      p({ id: "a", mustBuy: true, imageUrl: "a", createdAt: "2026-12-02T00:00:00.000Z" }),
      p({ id: "b", mustBuy: true, category: { main: "신발", sub: "스니커즈" }, imageUrl: "b", createdAt: "2026-12-03T00:00:00.000Z" }),
      p({ id: "c" }),
    ];
    const f = mustBuyFolder(list);
    expect(f?.count).toBe(2);
    expect(f?.covers.map((c) => c.id)).toEqual(["b", "a"]);
  });

  it("SAV-2 없으면 폴더도 없다", () => {
    expect(mustBuyFolder([p({ id: "a" })])).toBeNull();
    expect(mustBuyFolder([])).toBeNull();
  });

  it("SAV-2 샀어요·포기한 무조건 살 것은 세지 않는다(결정 대기만)", () => {
    expect(mustBuyFolder([p({ mustBuy: true, status: "purchased" }), p({ id: "x", mustBuy: true, status: "dropped" })])).toBeNull();
    expect(mustBuyFolder([p({ mustBuy: true, status: "purchased" }), p({ id: "x", mustBuy: true })])?.count).toBe(1);
  });

  it("SAV-2·TR-2 휴지통에 있는 무조건 살 것은 세지 않는다", () => {
    expect(mustBuyFolder([p({ mustBuy: true, deletedAt: "2026-12-02T00:00:00.000Z" })])).toBeNull();
  });

  it("SAV-2 무조건 살 것 폴더가 있어도 대분류 폴더의 개수는 그대로다(상품은 두 폴더에 보인다)", () => {
    const list = [p({ id: "a", mustBuy: true }), p({ id: "b" })];
    expect(folderSummaries(list).map((f) => [f.main, f.count, f.pending])).toEqual([["상의", 2, 2]]);
  });

  it("MB-2 폴더 안에서는 별 켠 상품이 맨 위(결정 대기 최신보다도 위), 결정한 별 상품은 결정 대기 뒤로 간다", () => {
    const list = [
      p({ id: "new", createdAt: "2026-12-05T00:00:00.000Z" }),
      p({ id: "star-old", mustBuy: true, createdAt: "2026-11-01T00:00:00.000Z" }),
      p({ id: "star-bought", mustBuy: true, status: "purchased", createdAt: "2026-11-02T00:00:00.000Z" }),
    ];
    expect(sortForFolder(list).map((x) => x.id)).toEqual(["star-old", "star-bought", "new"]);
  });

  it("SAV-2 /saved/mustbuy는 무조건 살 것 폴더, 대분류 이름은 대분류 폴더, 그 밖은 없음", () => {
    expect(parseFolder("mustbuy")).toBe("mustbuy");
    expect(parseFolder(encodeURIComponent("상의"))).toBe("상의");
    expect(parseFolder("없는폴더")).toBeNull();
    expect(parseFolder("%E0%A4%A")).toBeNull(); // 깨진 인코딩
    expect(folderFromParam("mustbuy")).toBeNull(); // 대분류만 받는 기존 함수는 그대로
  });
});

describe("SAV-3 휴지통 항목", () => {
  it('SAV-3 "휴지통 (N)"을 보여 준다', () => {
    expect(trashEntry(3)).toEqual({ label: "휴지통 (3)", dim: false });
  });

  it("SAV-3 0개면 흐리게", () => {
    expect(trashEntry(0)).toEqual({ label: "휴지통 (0)", dim: true });
  });
});

describe("TR-3·TR-4 보관 기간 계산", () => {
  const deletedAt = "2026-12-04T03:00:00.000Z";
  const at = (ms: number) => new Date(Date.parse(deletedAt) + ms);
  const DAY = 24 * 60 * 60 * 1000;

  it("TR-4 보관 기간은 30일", () => {
    expect(TRASH_DAYS).toBe(30);
  });

  it("TR-4 기준 시각은 지금 - 30일(UTC 시각 그대로, 서버 시간대와 무관)", () => {
    expect(trashCutoffIso(new Date("2027-01-03T03:00:00.000Z"))).toBe(deletedAt);
  });

  it("TR-4 정확히 30일째부터 만료, 1밀리초 전은 아직", () => {
    expect(isTrashExpired(deletedAt, at(30 * DAY - 1))).toBe(false);
    expect(isTrashExpired(deletedAt, at(30 * DAY))).toBe(true);
  });

  it('TR-3 "N일 후 영구 삭제": 방금 지웠으면 30일, 하루 지나면 29일', () => {
    expect(trashDaysLeft(deletedAt, at(0))).toBe(30);
    expect(trashDaysLeft(deletedAt, at(1000))).toBe(30);
    expect(trashDaysLeft(deletedAt, at(DAY))).toBe(29);
  });

  it("TR-3 마지막 날에는 1일 후, 0 이하로 내려가지 않는다", () => {
    expect(trashDaysLeft(deletedAt, at(29 * DAY))).toBe(1);
    expect(trashDaysLeft(deletedAt, at(30 * DAY - 1))).toBe(1);
    expect(trashDaysLeft(deletedAt, at(31 * DAY))).toBe(1);
  });
});

describe("SAV-6 폴더 안 '무조건 살 것 보기'", () => {
  const list = [
    p({ id: "a", category: { main: "상의", sub: "니트" }, mustBuy: true }),
    p({ id: "b", category: { main: "상의", sub: "셔츠" }, mustBuy: true, status: "purchased" }),
    p({ id: "c", category: { main: "상의", sub: "니트" } }),
    p({ id: "d", category: { main: "하의", sub: "데님" }, mustBuy: true }),
    p({ id: "e", category: { main: "상의", sub: "셔츠" }, mustBuy: true, deletedAt: "2026-12-02T00:00:00.000Z" }),
  ];
  const ids = (xs: Product[]) => xs.map((x) => x.id);

  it("SAV-6 끄면 그 대분류의 휴지통 밖 상품이 모두(정렬: 무조건 살 것 → 결정 대기 → 최신순)", () => {
    expect(ids(filterInFolder(list, "상의", { sub: null, mustBuyOnly: false }))).toEqual(["a", "b", "c"]);
  });

  it("SAV-6 켜면 그 폴더의 별 상품만 보인다(다른 폴더·휴지통은 제외, 결정한 별 상품은 포함)", () => {
    expect(ids(filterInFolder(list, "상의", { sub: null, mustBuyOnly: true }))).toEqual(["a", "b"]);
    expect(ids(filterInFolder(list, "하의", { sub: null, mustBuyOnly: true }))).toEqual(["d"]);
  });

  it("SAV-6 소분류 칩과 함께 적용된다", () => {
    expect(ids(filterInFolder(list, "상의", { sub: "니트", mustBuyOnly: true }))).toEqual(["a"]);
    expect(ids(filterInFolder(list, "상의", { sub: "셔츠", mustBuyOnly: true }))).toEqual(["b"]);
    expect(ids(filterInFolder(list, "상의", { sub: "니트", mustBuyOnly: false }))).toEqual(["a", "c"]);
  });

  it("SAV-6 별 상품이 없으면 빈 목록", () => {
    expect(filterInFolder(list, "아우터", { sub: null, mustBuyOnly: true })).toEqual([]);
  });
});
