import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { Product } from "@/domain/product";
import { FolderGrid } from "@/components/FolderGrid";
import { SavedChips } from "@/components/SavedChips";
import { folderCards, savedChips } from "@/lib/productView";

/** 화면 표시 계약: SAV-7(메인 폴더 카드·모자이크), SAV-1(메인 칩 줄). */

const base: Product = {
  id: "p1",
  source: "musinsa",
  url: "https://www.musinsa.com/products/1",
  name: "헤링본 울 니트",
  brand: "브랜드",
  imageUrl: "/api/images/a.webp",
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
const many = (n: number, over: Partial<Product> = {}) =>
  Array.from({ length: n }, (_, i) => ({ ...base, id: `p${i}`, ...over }));
const grid = (list: Product[]) => renderToStaticMarkup(createElement(FolderGrid, { cards: folderCards(list) }));
const cells = (html: string) => (html.match(/folder-mosaic__cell/g) ?? []).length;

describe("SAV-7 폴더 카드 모자이크", () => {
  it.each([
    [1, "1"],
    [2, "2"],
    [3, "3"],
    [4, "4"],
    [5, "4"],
  ])("SAV-7 상품 %i개면 모자이크 %s칸", (n, want) => {
    const html = renderToStaticMarkup(createElement(FolderGrid, { cards: folderCards(many(n)).filter((c) => c.folder === "상의") }));
    expect(html).toContain(`data-n="${want}"`);
    expect(cells(html)).toBe(Number(want));
  });

  it("SAV-7 사진 없는 칸은 대분류 아이콘, 사진은 lazy·no-referrer", () => {
    const html = grid([{ ...base, id: "a", imageUrl: null }, { ...base, id: "b" }]);
    expect(html).toContain("folder-mosaic__cell--empty");
    expect(html).toContain("<svg");
    expect(html).toMatch(/<img[^>]*loading="lazy"/);
    expect(html).toMatch(/<img[^>]*referrerPolicy="no-referrer"|<img[^>]*referrerpolicy="no-referrer"/);
  });

  it("SAV-7 카드는 폴더로 가는 링크이고 이름·개수·결정 대기를 보인다", () => {
    const html = grid([{ ...base, id: "a" }, { ...base, id: "b", status: "purchased" }]);
    expect(html).toContain('href="/saved/all"');
    expect(html).toContain(`href="/saved/${encodeURIComponent("상의")}"`);
    expect(html).toContain("2개");
    expect(html).toContain("결정 대기 1");
  });

  it("SAV-7 무조건 살 것 카드는 개수만", () => {
    const html = renderToStaticMarkup(
      createElement(FolderGrid, { cards: folderCards([{ ...base, mustBuy: true }]).filter((c) => c.folder === "mustbuy") }),
    );
    expect(html).toContain("무조건 살 것");
    expect(html).toContain("1개");
    expect(html).not.toContain("결정 대기");
  });
});

describe("SAV-1 메인 칩 줄", () => {
  it("SAV-1 메인에서는 고른 칩이 없고 전체 칩은 /saved/all로 간다", () => {
    const html = renderToStaticMarkup(createElement(SavedChips, { chips: savedChips(many(2)), current: null }));
    expect(html).not.toContain("aria-current");
    expect(html).toContain('href="/saved/all"');
  });
});
