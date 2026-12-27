import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Product } from "@/domain/product";

/**
 * LOG-5·LOG-6·LOG-10: 화면에서 누르면 어느 상품인지 함께 보낸다.
 * DOM 없이 그리므로 JSX가 만든 a·button의 onClick을 모아 직접 부른다.
 */
type Handler = { type: string; props: Record<string, unknown> };
const { handlers, track } = vi.hoisted(() => ({ handlers: [] as Handler[], track: vi.fn() }));
vi.mock("@/lib/track", () => ({ track }));
vi.mock("@/lib/clientApi", async (load) => ({
  ...(await load<typeof import("@/lib/clientApi")>()),
  patchProduct: vi.fn(async () => ({})),
}));

function collect<T extends (...args: never[]) => unknown>(jsx: T): T {
  return ((...args: unknown[]) => {
    const [type, props] = args as [unknown, Record<string, unknown>];
    if (type === "a" || type === "button") handlers.push({ type, props });
    return (jsx as unknown as (...a: unknown[]) => unknown)(...args);
  }) as unknown as T;
}
vi.mock("react/jsx-runtime", async (load) => {
  const m = await load<typeof import("react/jsx-runtime")>();
  return { ...m, jsx: collect(m.jsx), jsxs: collect(m.jsxs) };
});
vi.mock("react/jsx-dev-runtime", async (load) => {
  const m = await load<{ jsxDEV: (...a: never[]) => unknown }>();
  return { ...m, jsxDEV: collect(m.jsxDEV) };
});

const { AlertsContext } = await import("@/components/AlertsProvider");
const { AlertsView } = await import("@/components/AlertsView");
const { ProductCard } = await import("@/components/ProductCard");
const { ProductMenuSheet } = await import("@/components/ProductMenuSheet");
const { ToastProvider } = await import("@/components/Toast");

const ID = "7b0c1c1e-3f0a-4d55-9a51-0d1f0a6f2b11";
const AT = "2026-12-01T00:00:00.000Z";
const product: Product = {
  id: ID,
  source: "musinsa",
  url: "https://www.musinsa.com/products/1",
  name: "울 니트",
  brand: null,
  imageUrl: null,
  price: 50000,
  originalPrice: null,
  currency: "KRW",
  category: { main: "상의", sub: "니트" },
  attributes: { season: [], color: null, formality: null, style_tags: [] },
  discount: { isOnSale: false, salePrice: null, endsAt: null, fetchedAt: AT },
  status: "saved",
  mustBuy: false,
  mustBuyNote: null,
  mustBuyAt: null,
  deletedAt: null,
  createdAt: AT,
  updatedAt: AT,
};
const noop = () => undefined;
const click = (h: Handler | undefined) => (h!.props.onClick as () => void)();
const sent = () => track.mock.calls.map(([e]) => e);

beforeEach(() => {
  handlers.length = 0;
  track.mockClear();
});

describe("§8.12 상품 번호 남기기", () => {
  it("LOG-5·LOG-6 상품 카드의 링크·별·결정 버튼은 상품 번호를 보낸다", () => {
    renderToStaticMarkup(createElement(ProductCard, { product, onChanged: noop, onDeleted: noop, onMessage: noop }));
    const byClass = (c: string) => handlers.find((h) => String(h.props.className).includes(c));
    for (const c of ["product__photo", "product__info", "product__star-btn", "btn--buy", "btn--drop"]) click(byClass(c));
    expect(sent()).toEqual([
      { name: "shop_opened", props: { from: "photo", productId: ID } },
      { name: "shop_opened", props: { from: "info", productId: ID } },
      { name: "card_action", props: { action: "must_buy_on", view: "saved", productId: ID } },
      { name: "card_action", props: { action: "purchased", view: "saved", productId: ID } },
      { name: "card_action", props: { action: "dropped", view: "saved", productId: ID } },
    ]);
  });

  it("LOG-5 ⋯ 메뉴의 '쇼핑몰에서 보기'도 상품 번호를 보낸다", () => {
    renderToStaticMarkup(
      createElement(ProductMenuSheet, {
        product, open: true, busy: null, onClose: noop, onRefresh: noop, onSaveEnd: noop, onSaveLink: noop, onDelete: noop,
      }),
    );
    click(handlers.find((h) => h.type === "a"));
    expect(sent()).toEqual([{ name: "shop_opened", props: { from: "menu", productId: ID } }]);
  });

  it("LOG-5 '뭐 사지?'의 상품 링크는 from: alerts로 보낸다", () => {
    const data = {
      mustBuy: { active: [{ key: "k", product, reason: "b" as const, endsOn: null, text: "할인 중" }], waiting: [] },
      schedule: [],
      badge: { alerts: 1, cards: 0 },
    };
    renderToStaticMarkup(
      createElement(
        AlertsContext.Provider,
        { value: { data, loaded: true, error: null, refresh: async () => undefined } },
        createElement(ToastProvider, null, createElement(AlertsView)),
      ),
    );
    click(handlers.find((h) => h.type === "a" && h.props.className === "mb-item__link"));
    expect(sent()).toEqual([{ name: "shop_opened", props: { from: "alerts", productId: ID } }]);
  });
});
