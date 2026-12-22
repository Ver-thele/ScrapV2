import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { Product } from "@/domain/product";
import { DISCOUNT_PERIOD_NOTE, DiscountNote } from "@/components/DiscountNote";
import { ProductMenuSheet } from "@/components/ProductMenuSheet";

const base: Product = {
  id: "p1",
  source: "musinsa",
  url: "https://www.musinsa.com/products/1",
  name: "헤링본 울 니트",
  brand: "브랜드",
  imageUrl: null,
  price: 50000,
  originalPrice: 70000,
  currency: "KRW",
  category: { main: "상의", sub: "니트" },
  attributes: { season: [], color: null, formality: null, style_tags: [] },
  discount: { isOnSale: true, salePrice: 50000, endsAt: null, fetchedAt: "2026-12-01T00:00:00.000Z" },
  status: "saved",
  mustBuy: false,
  mustBuyNote: null,
  mustBuyAt: null,
  deletedAt: null,
  createdAt: "2026-12-01T00:00:00.000Z",
  updatedAt: "2026-12-01T00:00:00.000Z",
};
const noop = () => undefined;
const sheet = (product: Product) =>
  renderToStaticMarkup(
    createElement(ProductMenuSheet, {
      product,
      open: true,
      busy: null,
      onClose: noop,
      onRefresh: noop,
      onSaveEnd: noop,
      onSaveLink: noop,
      onDelete: noop,
    }),
  );

describe("SAV-8 할인 기간 안내", () => {
  it("문구는 판매 페이지에 적힌 기간만 보이고 상시 할인은 안 보인다고 알린다", () => {
    expect(DISCOUNT_PERIOD_NOTE).toBe("할인 기간은 판매 페이지에 적혀 있을 때만 보여요. 상시 할인은 표시되지 않아요.");
    expect(renderToStaticMarkup(createElement(DiscountNote))).toContain('class="discount-note"');
  });

  it("⋯ 메뉴에 '할인 종료일'이 있으면 그 밑에 안내가 보인다", () => {
    const html = sheet(base);
    expect(html).toContain("할인 종료일");
    expect(html).toContain(DISCOUNT_PERIOD_NOTE);
    expect(html.indexOf("할인 종료일")).toBeLessThan(html.indexOf(DISCOUNT_PERIOD_NOTE));
  });

  it("할인 중이 아니어서 '할인 종료일'이 없으면 안내도 없다", () => {
    expect(sheet({ ...base, discount: { ...base.discount, isOnSale: false, salePrice: null } })).not.toContain(DISCOUNT_PERIOD_NOTE);
  });
});
