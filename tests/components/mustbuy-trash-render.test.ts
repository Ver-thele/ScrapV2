import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { Product } from "@/domain/product";
import { ProductCard } from "@/components/ProductCard";
import { ProductMenuSheet } from "@/components/ProductMenuSheet";
import { SavedChips, TrashLink } from "@/components/SavedChips";
import { ToastProvider } from "@/components/Toast";
import { TrashView } from "@/components/TrashView";
import { savedChips } from "@/lib/productView";

/** 화면 표시 계약: SAV-1~3(칩 줄·휴지통 링크), MB-1·MB-2·CARD-1·CARD-6(카드·⋯ 메뉴), TR-3(휴지통 화면). */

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
const p = (over: Partial<Product>): Product => ({ ...base, ...over });

const noop = () => undefined;
function card(product: Product) {
  return renderToStaticMarkup(
    createElement(ProductCard, { product, onChanged: noop, onDeleted: noop, onMessage: noop }),
  );
}
function chips(list: Product[], current: "all" | Product["category"]["main"] | "mustbuy" | null = "all") {
  return renderToStaticMarkup(createElement(SavedChips, { chips: savedChips(list), current }));
}
function trash(count: number) {
  return renderToStaticMarkup(createElement(TrashLink, { count }));
}
function sheet(product: Product) {
  return renderToStaticMarkup(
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
}

describe("SAV-1~3 저장함 칩 줄(M7)", () => {
  it("SAV-1 칩은 링크이고 고른 칩에 aria-current, 개수가 붙는다", () => {
    const html = chips([p({ id: "a" }), p({ id: "b", category: { main: "신발", sub: "스니커즈" } })], "상의");
    expect(html).toContain('href="/saved/all"');
    expect(html).toContain('href="/saved/%EC%83%81%EC%9D%98"');
    expect(html.match(/aria-current="page"/g)).toHaveLength(1);
    const current = html.match(/<a[^>]*aria-current="page"[^>]*>[\s\S]*?<\/a>/)?.[0] ?? "";
    expect(current).toContain("상의");
    expect(current).toContain(">1<");
    expect(html).toContain(">2<"); // 전체
  });

  it('SAV-2 별 켠 결정 대기 상품이 있으면 [전체] 다음에 "무조건 살 것" 칩', () => {
    const html = chips([p({ id: "a" }), p({ id: "b", mustBuy: true })]);
    const mustAt = html.indexOf("무조건 살 것");
    expect(mustAt).toBeGreaterThan(html.indexOf("전체"));
    expect(mustAt).toBeLessThan(html.indexOf("상의"));
    expect(html).toContain('href="/saved/mustbuy"');
  });

  it("SAV-2 별 켠 상품이 없으면 칩도 없다", () => {
    expect(chips([p({ id: "a" })])).not.toContain("무조건 살 것");
  });

  it('SAV-3 "휴지통 (N)" 링크가 /trash로, 0개면 흐리게', () => {
    expect(trash(4)).toContain("휴지통 (4)");
    expect(trash(4)).toContain('href="/trash"');
    expect(trash(4)).not.toContain("is-dim");
    expect(trash(0)).toContain("is-dim");
  });
});

describe("MB-1·MB-2·CARD-6 상품 카드", () => {
  const starBtn = (html: string) => html.match(/<button[^>]*product__star-btn[^>]*>/)?.[0] ?? "";

  it("CARD-6 [무조건 살 것] 버튼은 사진 영역(오른쪽 위)에 있다", () => {
    const html = card(p({}));
    expect(starBtn(html)).not.toBe("");
    expect(html.indexOf("product__star-btn")).toBeLessThan(html.indexOf("product__body"));
  });

  it("CARD-6 카드에는 도구 줄이 없고 ⋯ 버튼(이름 붙은 aria-label)이 메뉴를 연다", () => {
    const html = card(p({}));
    expect(html).not.toContain("product__tools");
    expect(html).toMatch(/<button[^>]*aria-label="헤링본 울 니트 메뉴"[^>]*>/);
    expect(html).toContain('aria-haspopup="dialog"');
  });

  it("CARD-1 할인 중이면 할인율·할인가·정가 취소선, 소분류 줄은 없다", () => {
    const html = card(
      p({ originalPrice: 50000, discount: { isOnSale: true, salePrice: 40000, endsAt: null, fetchedAt: base.discount.fetchedAt } }),
    );
    expect(html).toContain("20%");
    expect(html).toContain("40,000원");
    expect(html).toMatch(/<s[^>]*>50,000원<\/s>/);
    expect(html).not.toContain("product__meta");
  });

  it("CARD-1 할인이 아니면 할인율 없이 가격만", () => {
    const html = card(p({}));
    expect(html).toContain("50,000원");
    expect(html).not.toContain("product__pct");
  });

  it("CARD-3 결정 대기면 [샀어요] [포기했어요]", () => {
    const html = card(p({}));
    expect(html).toContain(">샀어요<");
    expect(html).toContain(">포기했어요<");
  });

  it("MB-1 꺼져 있으면 aria-pressed=false, 켜져 있으면 true + 켜진 모양(is-on)", () => {
    expect(starBtn(card(p({ mustBuy: false })))).toContain('aria-pressed="false"');
    expect(starBtn(card(p({ mustBuy: false })))).not.toContain("is-on");
    const on = starBtn(card(p({ mustBuy: true })));
    expect(on).toContain('aria-pressed="true"');
    expect(on).toContain("is-on");
  });

  it("MB-1 누르면 바로 토글: 메모 입력칸·메모 수정 버튼·메모 줄이 없다", () => {
    for (const mustBuy of [false, true]) {
      const html = card(p({ mustBuy, mustBuyNote: "예전에 저장된 메모" }));
      expect(html).not.toContain("메모");
      expect(html).not.toContain("예전에 저장된 메모");
      expect(html).not.toContain("<input");
      expect(html).not.toContain("product__note");
    }
  });

});

describe("CARD-4·CARD-5·CARD-6 ⋯ 메뉴 시트", () => {
  const sale = (over: Partial<Product> = {}) =>
    p({ discount: { isOnSale: true, salePrice: 40000, endsAt: null, fetchedAt: base.discount.fetchedAt }, originalPrice: 50000, ...over });

  it("CARD-6 [삭제]와 CARD-4 [할인 다시 확인]이 있다", () => {
    const html = sheet(p({}));
    expect(html).toContain(">삭제<");
    expect(html).toContain("할인 다시 확인");
  });

  it("CARD-4 스크린샷 상품은 [할인 다시 확인]이 흐리다(aria-disabled)", () => {
    expect(sheet(p({ source: "screenshot", url: null }))).toMatch(/aria-disabled="true"[^>]*>[\s\S]*?할인 다시 확인/);
    expect(sheet(p({}))).not.toContain('aria-disabled="true"');
  });

  it("CARD-5 할인 중인 결정 대기 상품만 종료일 입력이 있다", () => {
    expect(sheet(sale())).toContain("할인 종료일");
    expect(sheet(p({}))).not.toContain("할인 종료일");
    expect(sheet(sale({ status: "purchased" }))).not.toContain("할인 종료일");
  });

  it("CARD-6 링크 상품은 [쇼핑몰에서 보기]가 새 탭 링크", () => {
    expect(sheet(p({}))).toMatch(/<a[^>]*href="https:\/\/www\.musinsa\.com\/products\/1"[^>]*target="_blank"/);
    expect(sheet(p({ source: "screenshot", url: null }))).not.toContain("쇼핑몰에서 보기");
  });
});

describe("CARD-7 ⋯ 메뉴 링크 넣기·바꾸기", () => {
  it("CARD-7 스크린샷 상품은 [링크 넣기], 링크 상품은 [링크 바꾸기]가 보인다", () => {
    const shot = sheet(p({ source: "screenshot", url: null }));
    expect(shot).toContain("링크 넣기");
    expect(shot).not.toContain("링크 바꾸기");
    const linked = sheet(p({}));
    expect(linked).toContain("링크 바꾸기");
    expect(linked).not.toContain("링크 넣기");
  });

  it("CARD-7 입력창은 처음에 닫혀 있다(누르면 열린다)", () => {
    const html = sheet(p({ source: "screenshot", url: null }));
    expect(html).toMatch(/aria-expanded="false"[^>]*>[\s\S]*?링크 넣기/);
    expect(html).not.toContain('type="url"');
  });
});

describe("TR-3 휴지통 화면", () => {
  // 셸(AppShell)이 ToastProvider로 감싸 주는 것을 그대로 흉내 낸다
  const view = (list: Product[]) =>
    renderToStaticMarkup(createElement(ToastProvider, null, createElement(TrashView, { initialProducts: list })));
  const ago = (days: number) => new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();

  it('TR-3 카드마다 "N일 후 영구 삭제"와 [복원] [영구 삭제]', () => {
    const html = view([p({ id: "a", name: "방금", deletedAt: ago(0) }), p({ id: "b", name: "닷새", deletedAt: ago(5) })]);
    expect(html).toContain("30일 후 영구 삭제");
    expect(html).toContain("25일 후 영구 삭제");
    expect(html.match(/>복원</g)).toHaveLength(2);
    expect(html.match(/>영구 삭제</g)).toHaveLength(2);
  });

  it("TR-3 위쪽에 [휴지통 비우기]", () => {
    const html = view([p({ deletedAt: ago(1) })]);
    expect(html).toContain("휴지통 비우기");
    expect(html.indexOf("휴지통 비우기")).toBeLessThan(html.indexOf("영구 삭제"));
  });

  it("TR-3 최근 삭제 순으로 받은 순서를 그대로 보여 준다", () => {
    const html = view([p({ id: "a", name: "최근", deletedAt: ago(1) }), p({ id: "b", name: "오래", deletedAt: ago(9) })]);
    expect(html.indexOf("최근")).toBeLessThan(html.indexOf("오래"));
  });

  it("TR-3 비어 있으면 안내 문장만 보이고 [휴지통 비우기]는 없다", () => {
    const html = view([]);
    expect(html).toContain("휴지통이 비어 있어요");
    expect(html).not.toContain("휴지통 비우기");
  });

  it("TR-3 보관 기간 안내: 30일 동안 보관돼요", () => {
    expect(view([p({ deletedAt: ago(1) })])).toContain("30일 동안");
  });
});
