import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { Product } from "@/domain/product";
import { FolderGrid } from "@/components/FolderGrid";
import { MustBuyFilter } from "@/components/MustBuyFilter";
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

describe("SAV-1 저장함 선반(MVP)", () => {
  it("SAV-1 폴더마다 한 줄 선반: 제목·N개·[전체 보기], 상품은 폴더 순서, 누르면 그 폴더의 그 상품 위치로", () => {
    const html = grid(
      [
        p({ id: "old", name: "오래된 니트", createdAt: "2026-11-01T00:00:00.000Z" }),
        p({ id: "new", name: "새 셔츠", createdAt: "2026-12-03T00:00:00.000Z" }),
      ],
      0,
    );
    expect(html).toContain("전체 보기");
    expect(html).toContain('href="/saved/%EC%83%81%EC%9D%98"');
    expect(html).toContain('href="/saved/%EC%83%81%EC%9D%98#p-new"');
    expect(html.indexOf("새 셔츠")).toBeLessThan(html.indexOf("오래된 니트"));
    expect(html).toContain("2개 · 결정 대기 2개");
  });

  it("SAV-2 무조건 살 것 선반의 상품은 /saved/mustbuy#p-<id>로, 별 표시가 붙는다", () => {
    const html = grid([p({ id: "s", name: "별 코트", mustBuy: true })], 0);
    expect(html).toContain('href="/saved/mustbuy#p-s"');
    expect(html).toMatch(/shelf__star/);
  });

  it("SAV-1 사진이 없으면 대분류 아이콘(색 없음)", () => {
    const html = grid([p({ id: "x", imageUrl: null, category: { main: "뷰티", sub: "스킨케어" } })], 0);
    expect(html).toMatch(/shelf__thumb[^"]*"[^>]*>\s*<svg/);
    expect(html).not.toContain("--cat");
  });
});

describe("MB-1·MB-2·CARD-6 상품 카드", () => {
  const starBtn = (html: string) => html.match(/<button[^>]*product__star-btn[^>]*>/)?.[0] ?? "";

  it("CARD-6 [무조건 살 것] 버튼은 사진 영역(오른쪽 위)에 있고 아래 도구 줄에는 없다", () => {
    const html = card(p({}));
    expect(starBtn(html)).not.toBe("");
    expect(html.indexOf("product__star-btn")).toBeLessThan(html.indexOf("product__body"));
    expect(html.indexOf("product__star-btn")).toBeLessThan(html.indexOf("product__tools"));
    const tools = html.slice(html.indexOf("product__tools"));
    expect(tools).not.toContain("무조건 살 것");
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

  it("CARD-6 [삭제] 버튼은 그대로 있다", () => {
    expect(card(p({}))).toContain("삭제");
  });
});

describe("SAV-6 '무조건 살 것 보기' 체크박스", () => {
  const filter = (checked: boolean) =>
    renderToStaticMarkup(createElement(MustBuyFilter, { checked, onChange: noop }));

  it('SAV-6 "무조건 살 것 보기" 라벨이 붙은 체크박스', () => {
    const html = filter(false);
    expect(html).toContain('type="checkbox"');
    expect(html).toContain("무조건 살 것 보기");
    expect(html).not.toContain("checked");
  });

  it("SAV-6 켜진 상태", () => {
    expect(filter(true)).toContain("checked");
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
