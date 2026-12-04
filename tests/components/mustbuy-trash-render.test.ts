import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { Product } from "@/domain/product";
import { FolderGrid } from "@/components/FolderGrid";
import { ProductCard } from "@/components/ProductCard";
import { ToastProvider } from "@/components/Toast";
import { TrashView } from "@/components/TrashView";
import { folderSummaries, mustBuyFolder } from "@/lib/productView";

/** 화면 표시 계약: SAV-2·SAV-3(폴더 목록), MB-1·MB-2·CARD-6(카드), TR-3(휴지통 화면). */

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
function grid(list: Product[], trashCount: number) {
  return renderToStaticMarkup(
    createElement(FolderGrid, {
      folders: folderSummaries(list),
      mustBuy: mustBuyFolder(list),
      trashCount,
      highlight: null,
    }),
  );
}

describe("SAV-2·SAV-3 저장함 폴더 목록", () => {
  it('SAV-2 별 켠 결정 대기 상품이 있으면 맨 앞에 "무조건 살 것" 폴더', () => {
    const html = grid([p({ id: "a" }), p({ id: "b", mustBuy: true })], 0);
    const mustAt = html.indexOf("무조건 살 것");
    expect(mustAt).toBeGreaterThanOrEqual(0);
    expect(mustAt).toBeLessThan(html.indexOf("상의"));
    expect(html).toContain('href="/saved/mustbuy"');
  });

  it("SAV-2 별 켠 상품이 없으면 폴더가 없다", () => {
    expect(grid([p({ id: "a" })], 0)).not.toContain("무조건 살 것");
  });

  it('SAV-3 맨 끝에 "휴지통 (N)" 항목이 /trash로 연결된다', () => {
    const html = grid([p({ id: "a", category: { main: "신발", sub: "스니커즈" } }), p({ id: "b" })], 4);
    expect(html).toContain("휴지통 (4)");
    expect(html).toContain('href="/trash"');
    expect(html.indexOf("휴지통 (4)")).toBeGreaterThan(html.indexOf("신발"));
    expect(html.lastIndexOf("<li")).toBeLessThan(html.indexOf("휴지통 (4)"));
  });

  it("SAV-3 0개면 흐리게(is-dim), 있으면 흐리지 않다", () => {
    expect(grid([p({})], 0)).toMatch(/class="[^"]*is-dim[^"]*"[^>]*href="\/trash"|href="\/trash"[^>]*class="[^"]*is-dim/);
    expect(grid([p({})], 2)).not.toContain("is-dim");
  });

  it("SAV-3 상품이 하나도 없어도 휴지통 항목은 있다(휴지통에만 있는 경우를 위해)", () => {
    expect(grid([], 3)).toContain("휴지통 (3)");
  });
});

describe("MB-1·MB-2·CARD-6 상품 카드", () => {
  it("CARD-6 [무조건 살 것] 버튼이 있고 꺼져 있으면 aria-pressed=false", () => {
    const html = card(p({}));
    expect(html).toMatch(/aria-pressed="false"[^>]*>[^<]*(<[^>]+>)*[^<]*무조건 살 것/);
  });

  it("MB-2 켜져 있으면 별 배지와 메모를 보여 준다", () => {
    const html = card(p({ mustBuy: true, mustBuyNote: "월급날 사기" }));
    expect(html).toContain("product__star");
    expect(html).toContain("월급날 사기");
    expect(html).toMatch(/aria-pressed="true"/);
  });

  it("MB-2 꺼져 있으면 별 배지도 메모 칸도 없다", () => {
    const html = card(p({ mustBuy: false, mustBuyNote: null }));
    expect(html).not.toContain("product__star");
    expect(html).not.toContain("product__note");
  });

  it("MB-2 메모가 없는 별 상품은 메모 줄을 그리지 않는다", () => {
    const html = card(p({ mustBuy: true, mustBuyNote: null }));
    expect(html).toContain("product__star");
    expect(html).not.toContain("product__note");
  });

  it("MB-2 메모에 들어 있는 태그는 글자로만 보인다(이스케이프)", () => {
    const html = card(p({ mustBuy: true, mustBuyNote: "<img src=x onerror=alert(1)>" }));
    expect(html).not.toContain("<img src=x");
    expect(html).toContain("&lt;img");
  });

  it("CARD-6 [삭제] 버튼은 그대로 있다", () => {
    expect(card(p({}))).toContain("삭제");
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
