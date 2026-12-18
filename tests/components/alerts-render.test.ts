import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { AlertsResponse, Trigger } from "@/domain/alert";
import type { Product } from "@/domain/product";
import { AlertsContext, titleWithCount } from "@/components/AlertsProvider";
import { AlertsView } from "@/components/AlertsView";
import { discountRate, eulReul, timeLeftText } from "@/components/CardsView";
import { ToastProvider } from "@/components/Toast";
import { buildMustBuyAlerts, buildScheduleAlerts } from "@/lib/alerts";
import { endOfDayKst } from "@/lib/kst";

/** 화면 표시 계약: NOTI-1 순서, MB-6 접어 둔 대기 목록, NOTI-4 탭 제목, CLN-2 시간·할인율 문구. */

const NOW = new Date("2026-12-04T10:00:00+09:00");

const product = (over: Partial<Product>): Product => ({
  id: crypto.randomUUID(),
  source: "musinsa",
  url: "https://www.musinsa.com/products/1",
  name: "울 코트",
  brand: "브랜드",
  imageUrl: null,
  price: 100000,
  originalPrice: 150000,
  currency: "KRW",
  category: { main: "아우터", sub: "코트" },
  attributes: { season: ["winter"], color: null, formality: "formal", style_tags: ["결혼식"] },
  discount: { isOnSale: true, salePrice: 100000, endsAt: endOfDayKst("2026-12-05"), fetchedAt: NOW.toISOString() },
  status: "saved",
  mustBuy: true,
  mustBuyNote: null,
  mustBuyAt: NOW.toISOString(),
  deletedAt: null,
  createdAt: NOW.toISOString(),
  updatedAt: NOW.toISOString(),
  ...over,
});
const trigger = (over: Partial<Trigger>): Trigger => ({
  id: crypto.randomUUID(),
  text: "결혼식",
  title: "결혼식",
  date: "2026-12-09",
  notifyOn: "2026-12-02",
  dismissed: false,
  createdAt: NOW.toISOString(),
  ...over,
});

function render(data: AlertsResponse) {
  return renderToStaticMarkup(
    createElement(
      AlertsContext.Provider,
      { value: { data, loaded: true, error: null, refresh: async () => undefined } },
      createElement(ToastProvider, null, createElement(AlertsView)),
    ),
  );
}

describe("NOTI-1 뭐 사지? 화면", () => {
  it("NOTI-1 순서: 일정 입력칸 → 지금 볼 일정 추천 → 무조건 살 것 → 예정된 일정 → 확인한 일정", () => {
    const products = [
      product({ name: "알림 코트" }),
      product({ name: "대기 니트", discount: { isOnSale: false, salePrice: null, endsAt: null, fetchedAt: NOW.toISOString() } }),
    ];
    const mustBuy = buildMustBuyAlerts(products, new Set(), NOW);
    const schedule = buildScheduleAlerts(
      [
        trigger({ title: "결혼식" }),
        trigger({ title: "송년회", text: "송년회", date: "2026-12-20", notifyOn: "2026-12-13" }),
        trigger({ title: "면접", text: "면접", date: "2026-12-08", notifyOn: "2026-12-01", dismissed: true }),
      ],
      products,
      NOW,
    );
    const html = render({ mustBuy, schedule, badge: { alerts: 2, cards: 0 } });
    const order = ["어떤 일정이 있나요?", "지금 볼 일정", "무조건 살 것</h2>", "예정된 일정", "확인한 일정"].map((t) => html.indexOf(t));
    expect(order.every((i) => i >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    // MB-6: 알림 있는 상품이 위, 기다리는 상품은 접어 둔 목록
    expect(html.indexOf("알림 코트")).toBeLessThan(html.indexOf("할인 소식을 기다리는 중 1개"));
    expect(html).toMatch(/<details class="mb-waiting"><summary>할인 소식을 기다리는 중 1개<\/summary>/);
    expect(html).toContain("할인 1일 후 종료");
    // SCH-4: 지금 볼 알림에는 [확인], 확인한 알림에는 [다시 보기]
    expect(html).toContain("12월 9일 (수) 결혼식까지 5일 남았어요");
    expect(html).toContain("다시 보기");
    expect(html).toContain("12월 13일 (일)에 알려 드릴게요");
    // SCH-5: 지금 볼·예정된 일정에는 [날짜 고치기]
    expect(html.split("날짜 고치기").length - 1).toBe(2);
    expect(html).toMatch(/<h1[^>]*>뭐 사지\?<\/h1>/);
    expect(html).not.toContain("옷을 골라");
  });

  it("NOTI-1 아무 알림도 없으면 일정 입력칸과 빈 안내만 보인다", () => {
    const html = render({ mustBuy: { active: [], waiting: [] }, schedule: [], badge: { alerts: 0, cards: 0 } });
    expect(html).toContain("어울리는 상품을 골라 드릴게요");
    expect(html).toContain("예: 다음주 수요일 결혼식");
    expect(html).not.toContain("무조건 살 것</h2>");
  });
});

describe("NOTI-4 탭 제목", () => {
  it("NOTI-4 '(2) Team 2 MVP', 0이면 숫자 없음, 이미 붙은 숫자는 바꾼다", () => {
    expect(titleWithCount("Team 2 MVP", 2)).toBe("(2) Team 2 MVP");
    expect(titleWithCount("알림 · Team 2 MVP", 3)).toBe("(3) 알림 · Team 2 MVP");
    expect(titleWithCount("(2) Team 2 MVP", 0)).toBe("Team 2 MVP");
    expect(titleWithCount("(2) Team 2 MVP", 5)).toBe("(5) Team 2 MVP");
    expect(titleWithCount("Team 2 MVP", 120)).toBe("(99+) Team 2 MVP");
  });
});

describe("CLN-2 정리 카드 문구", () => {
  it("CLN-2 '할인 종료까지 N시간 M분', 할인율, 조사", () => {
    const now = Date.parse("2026-12-04T10:00:00+09:00");
    expect(timeLeftText(endOfDayKst("2026-12-04"), now)).toBe("할인 종료까지 13시간 59분");
    expect(timeLeftText(new Date(now + 5 * 60_000).toISOString(), now)).toBe("할인 종료까지 5분");
    expect(timeLeftText(new Date(now - 1).toISOString(), now)).toBe("할인이 끝났어요");
    expect(discountRate(product({}))).toBe(33);
    expect(discountRate(product({ originalPrice: null }))).toBeNull();
    expect(eulReul("코트")).toBe("를");
    expect(eulReul("니트 셔츠")).toBe("를");
    expect(eulReul("울 블렌드 싱글 코트")).toBe("를");
    expect(eulReul("데님")).toBe("을");
    expect(eulReul("NB530")).toBe("을");
  });
});
