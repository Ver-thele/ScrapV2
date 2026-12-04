import { describe, expect, it } from "vitest";
import type { Trigger } from "@/domain/alert";
import type { Product } from "@/domain/product";
import {
  buildCleanupCards,
  buildMustBuyAlerts,
  buildScheduleAlerts,
  countBadge,
  mustBuyAlertKey,
  productIdOfAlertKey,
  splitScheduleAlerts,
} from "@/lib/alerts";
import { endOfDayKst } from "@/lib/kst";
import { buildFixtures } from "../helpers/fixtures";

const NOW = new Date("2026-12-03T10:00:00+09:00"); // 목요일
const HOUR = 3_600_000;

/** 무조건 살 것·결정 대기 기본 상품을 바꿔 쓴다. */
function mb(over: Partial<Product> & { endsOn?: string | null; onSale?: boolean } = {}): Product {
  const base = buildFixtures(NOW).find((p) => p.name === "울 블렌드 싱글 코트")!;
  const { endsOn, onSale, ...rest } = over;
  const endsAt = endsOn === undefined ? base.discount.endsAt : endsOn === null ? null : endOfDayKst(endsOn);
  return {
    ...base,
    id: crypto.randomUUID(),
    discount: { ...base.discount, isOnSale: onSale ?? true, endsAt },
    ...rest,
  };
}

describe("MB-3 무조건 살 것 알림 조건", () => {
  it("MB-3 (a) 종료까지 3일 이하 / (b) 할인 중(종료일 미정·4일 이상) / 할인 아님은 대기", () => {
    const today = mb({ endsOn: "2026-12-03" });
    const three = mb({ endsOn: "2026-12-06" });
    const four = mb({ endsOn: "2026-12-07" });
    const unknown = mb({ endsOn: null });
    const notOnSale = mb({ onSale: false, endsOn: null });
    const { active, waiting } = buildMustBuyAlerts([four, unknown, notOnSale, three, today], new Set(), NOW);
    expect(active.map((a) => [a.product.id, a.reason, a.text])).toEqual([
      [today.id, "a", "할인 오늘 종료"],
      [three.id, "a", "할인 3일 후 종료"],
      [four.id, "b", "할인 중 · 12월 7일 (월) 종료"],
      [unknown.id, "b", "할인 중 · 종료일 미정"],
    ]);
    expect(waiting.map((p) => p.id)).toEqual([notOnSale.id]);
  });

  it("MB-3 결정 대기인 무조건 살 것만: 별 없는 상품·결정한 상품·휴지통 상품은 알림도 대기도 아니다", () => {
    const list = [
      mb({ mustBuy: false, mustBuyAt: null }),
      mb({ status: "purchased" }),
      mb({ status: "dropped" }),
      mb({ deletedAt: NOW.toISOString() }),
    ];
    expect(buildMustBuyAlerts(list, new Set(), NOW)).toEqual({ active: [], waiting: [] });
  });

  it("MB-4 알림 키 = mustbuy:<id>:<a|b>:<종료일 또는 none>, 키에서 상품 id를 다시 읽는다", () => {
    const p = mb({ endsOn: "2026-12-05" });
    const [a] = buildMustBuyAlerts([p], new Set(), NOW).active;
    expect(a!.key).toBe(`mustbuy:${p.id}:a:2026-12-05`);
    expect(mustBuyAlertKey(p.id, "b", null)).toBe(`mustbuy:${p.id}:b:none`);
    expect(productIdOfAlertKey(a!.key)).toBe(p.id);
    expect(productIdOfAlertKey("mustbuy:../x:a:none")).toBeNull();
    expect(productIdOfAlertKey(`mustbuy:${p.id}:c:none`)).toBeNull();
  });

  it("MB-4 확인한 알림은 빠지고, 이유나 종료일이 바뀌면 다시 뜬다", () => {
    const p = mb({ endsOn: "2026-12-10" }); // (b)
    const key = buildMustBuyAlerts([p], new Set(), NOW).active[0]!.key;
    const dismissed = new Set([key]);
    expect(buildMustBuyAlerts([p], dismissed, NOW).active).toEqual([]);
    // 종료일이 바뀌면 다시
    const moved = { ...p, discount: { ...p.discount, endsAt: endOfDayKst("2026-12-12") } };
    expect(buildMustBuyAlerts([moved], dismissed, NOW).active).toHaveLength(1);
    // 시간이 지나 (b) → (a)가 되면 다시
    const later = new Date("2026-12-07T10:00:00+09:00");
    expect(buildMustBuyAlerts([p], dismissed, later).active[0]).toMatchObject({ reason: "a" });
  });

  it("MB-5 샀어요·포기·삭제하면 그 상품의 알림은 사라진다(조회할 때 계산)", () => {
    const p = mb({ endsOn: "2026-12-04" });
    expect(buildMustBuyAlerts([p], new Set(), NOW).active).toHaveLength(1);
    for (const changed of [{ ...p, status: "purchased" as const }, { ...p, status: "dropped" as const }, { ...p, deletedAt: NOW.toISOString() }]) {
      expect(buildMustBuyAlerts([changed], new Set(), NOW).active).toEqual([]);
    }
  });
});

describe("NOTI-2 배지", () => {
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

  it("NOTI-2 알림 배지 = 확인 안 한 무조건 살 것 알림 + 확인 안 한 지금 볼 일정 알림, 정리 배지 = 정리 카드 수", () => {
    const products = [mb({ endsOn: "2026-12-04" }), mb({ endsOn: null }), mb({ onSale: false, endsOn: null })];
    const mustBuy = buildMustBuyAlerts(products, new Set([`mustbuy:${products[1]!.id}:b:none`]), NOW);
    const schedule = buildScheduleAlerts(
      [
        trigger({}), // 지금 볼
        trigger({ dismissed: true }), // 확인함
        trigger({ date: "2026-12-20", notifyOn: "2026-12-13" }), // 예정
        trigger({ date: "2026-12-01", notifyOn: "2026-11-24" }), // 지난 일정
      ],
      products,
      NOW,
    );
    const split = splitScheduleAlerts(schedule);
    expect([split.now.length, split.later.length, split.seen.length]).toEqual([1, 1, 1]);
    const cards = buildCleanupCards(products, NOW);
    expect(countBadge(mustBuy.active, schedule, cards)).toEqual({ alerts: 2, cards: cards.length });
  });
});

describe("CLN-1 정리 카드 정렬", () => {
  it("CLN-1 무조건 살 것 먼저, 그다음 임박순. 결정한 상품·할인 아님·휴지통은 빠진다", () => {
    const at = (h: number) => new Date(NOW.getTime() + h * HOUR).toISOString();
    const base = mb();
    const mk = (name: string, hours: number, over: Partial<Product> = {}) => ({
      ...base,
      id: crypto.randomUUID(),
      name,
      mustBuy: false,
      discount: { ...base.discount, endsAt: at(hours) },
      ...over,
    });
    const list = [
      mk("일반 5시간", 5),
      mk("일반 1시간", 1),
      mk("별 20시간", 20, { mustBuy: true }),
      mk("별 3시간", 3, { mustBuy: true }),
      mk("25시간", 25),
      mk("샀어요", 2, { status: "purchased" }),
      mk("휴지통", 2, { deletedAt: NOW.toISOString() }),
      mk("할인 아님", 2, { discount: { ...base.discount, isOnSale: false, endsAt: at(2) } }),
    ];
    expect(buildCleanupCards(list, NOW).map((p) => p.name)).toEqual(["별 3시간", "별 20시간", "일반 1시간", "일반 5시간"]);
  });
});
