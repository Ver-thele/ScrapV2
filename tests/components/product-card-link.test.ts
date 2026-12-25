import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { Product } from "@/domain/product";
import { ProductCard } from "@/components/ProductCard";

/** CARD-1 (M11): 링크 상품은 사진뿐 아니라 브랜드·이름·가격을 눌러도 원래 쇼핑몰 페이지가 새 탭으로 열린다. */

const base: Product = {
  id: "p1",
  source: "musinsa",
  url: "https://www.musinsa.com/products/1",
  name: "헤링본 울 니트",
  brand: "브랜드",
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
const noop = () => undefined;
const card = (over: Partial<Product> = {}) =>
  renderToStaticMarkup(
    createElement(ProductCard, { product: { ...base, ...over }, onChanged: noop, onDeleted: noop, onMessage: noop }),
  );

/** class="product__info" 링크 블록(브랜드·이름·가격)을 잘라 낸다. */
function infoLink(html: string): string | null {
  const m = html.match(/<a class="product__info"[^>]*>[\s\S]*?<\/a>/);
  return m ? m[0] : null;
}

describe("CARD-1 상품 카드 링크", () => {
  it("CARD-1 링크 상품은 브랜드·이름·가격 블록이 원래 페이지를 새 탭으로 여는 링크다", () => {
    const link = infoLink(card());
    expect(link).not.toBeNull();
    expect(link).toContain('href="https://www.musinsa.com/products/1"');
    expect(link).toContain('target="_blank"');
    expect(link).toMatch(/rel="noopener noreferrer"/);
    expect(link).toContain("헤링본 울 니트");
    expect(link).toContain("50,000");
    expect(link).toContain("브랜드");
  });

  it("CARD-1 ⋯ 메뉴·별·결정 버튼은 링크 안에 들어가지 않는다", () => {
    const link = infoLink(card())!;
    expect(link).not.toContain("<button");
  });

  it("CARD-1 사진도 계속 같은 페이지로 가는 링크다", () => {
    expect(card()).toMatch(/<a class="product__photo" href="https:\/\/www\.musinsa\.com\/products\/1"/);
  });

  it("CARD-1 주소가 없는 스크린샷 상품은 링크를 만들지 않는다", () => {
    const html = card({ source: "screenshot", url: null });
    expect(html).not.toContain("<a ");
    expect(html).toContain("헤링본 울 니트");
  });
});
