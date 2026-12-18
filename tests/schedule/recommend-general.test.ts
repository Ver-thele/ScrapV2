import { describe, expect, it } from "vitest";
import type { TriggerInterpretation } from "@/domain/alert";
import type { Product } from "@/domain/product";
import { buildScheduleAlerts } from "@/lib/alerts";
import { recommendForEvent } from "@/lib/recommend";
import { buildFixtures } from "../helpers/fixtures";

const NOW = new Date("2026-12-03T10:00:00+09:00");

/** 옷이 아닌 상품(계절·격식·태그 없음). */
function item(name: string, main: Product["category"]["main"], sub: string, over: Partial<Product> = {}): Product {
  const base = buildFixtures(NOW)[0]!;
  return {
    ...base,
    id: crypto.randomUUID(),
    name,
    brand: null,
    mustBuy: false,
    mustBuyAt: null,
    category: { main, sub },
    attributes: { season: [], color: null, formality: null, style_tags: [] },
    discount: { ...base.discount, isOnSale: false, salePrice: null, endsAt: null },
    ...over,
  };
}

const camping: TriggerInterpretation = {
  occasion: "캠핑",
  categories: [{ main: "취미·스포츠", sub: "캠핑/아웃도어" }],
  keywords: ["랜턴", "텀블러"],
  formality: [],
  styleTags: [],
};

describe("SCH-3 쇼핑 전반 추천", () => {
  it("SCH-3 '다음주 캠핑' → 캠핑/아웃도어 상품과 키워드가 맞는 상품만, 점수순", () => {
    const tent = item("원터치 캠핑 텐트", "취미·스포츠", "캠핑/아웃도어");
    const tumbler = item("보온 텀블러 500ml", "리빙", "주방");
    const cream = item("수분 크림", "뷰티", "스킨케어");
    const recs = recommendForEvent([cream, tumbler, tent], { date: "2026-12-12", interpretation: camping }, NOW);
    expect(recs.map((r) => r.product.name)).toEqual(["원터치 캠핑 텐트", "보온 텀블러 500ml"]);
    expect(recs[0]!.reasons).toContain("캠핑/아웃도어");
    expect(recs[1]!.reasons).toContain("텀블러");
  });

  it("SCH-3 같은 대분류(소분류 다름)도 맞는 것으로 본다, 소분류가 맞으면 더 높게", () => {
    const run = item("요가 매트", "취미·스포츠", "운동");
    const tent = item("캠핑 의자", "취미·스포츠", "캠핑/아웃도어");
    const recs = recommendForEvent([run, tent], { date: "2026-12-12", interpretation: camping }, NOW);
    expect(recs.map((r) => r.product.name)).toEqual(["캠핑 의자", "요가 매트"]);
  });

  it("SCH-3 무조건 살 것·할인은 점수를 더한다, 결정한 상품·휴지통은 빠진다", () => {
    const a = item("캠핑 매트", "취미·스포츠", "캠핑/아웃도어");
    const b = item("캠핑 테이블", "취미·스포츠", "캠핑/아웃도어", { mustBuy: true, mustBuyAt: NOW.toISOString() });
    const bought = item("캠핑 체어", "취미·스포츠", "캠핑/아웃도어", { status: "purchased" });
    const trashed = item("캠핑 버너", "취미·스포츠", "캠핑/아웃도어", { deletedAt: NOW.toISOString() });
    const recs = recommendForEvent([a, b, bought, trashed], { date: "2026-12-12", interpretation: camping }, NOW);
    expect(recs.map((r) => r.product.name)).toEqual(["캠핑 테이블", "캠핑 매트"]);
    expect(recs[0]!.reasons).toContain("무조건 살 것");
  });

  it("SCH-3 해석이 비면(행사 없음) 결정 대기 상품 전부가 후보", () => {
    const empty: TriggerInterpretation = { occasion: null, categories: [], keywords: [], formality: [], styleTags: [] };
    const recs = recommendForEvent([item("수분 크림", "뷰티", "스킨케어")], { date: "2026-12-12", interpretation: empty }, NOW);
    expect(recs).toHaveLength(1);
  });

  it("SCH-3 옛 일정(interpretation 없음)은 원문의 행사 규칙으로 추천한다(하위 호환)", () => {
    const products = buildFixtures(NOW);
    const [alert] = buildScheduleAlerts(
      [{ id: "t1", text: "다음주 수요일 결혼식", title: "결혼식", date: "2026-12-09", notifyOn: "2026-12-02", dismissed: false, createdAt: NOW.toISOString() }],
      products,
      NOW,
    );
    expect(alert!.occasionLabel).toBe("결혼식");
    expect(alert!.items.length).toBeGreaterThan(0);
    expect(alert!.items.map((r) => r.product.name)).toContain("울 블렌드 싱글 코트");
  });

  it("SCH-3 저장된 해석이 있으면 그걸 쓴다", () => {
    const tent = item("원터치 캠핑 텐트", "취미·스포츠", "캠핑/아웃도어");
    const [alert] = buildScheduleAlerts(
      [{ id: "t1", text: "다음주 토요일 캠핑", title: "캠핑", date: "2026-12-12", notifyOn: "2026-12-05", dismissed: false, createdAt: NOW.toISOString(), interpretation: camping }],
      [tent, ...buildFixtures(NOW)],
      NOW,
    );
    expect(alert!.occasionLabel).toBe("캠핑");
    expect(alert!.items.map((r) => r.product.name)).toEqual(["원터치 캠핑 텐트"]);
  });
});
