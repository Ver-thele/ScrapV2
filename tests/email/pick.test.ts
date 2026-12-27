import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { ProductSchema, type Product } from "@/domain/product";
import { lastSaleDay, MAX_EMAILS_PER_DAY, pickEmailAlerts } from "@/lib/emailAlerts";
import { endOfDayKst } from "@/lib/kst";
import { newProduct } from "../helpers/products";

// 예약 실행 시각: 2026-12-30 09:10 KST
const NOW = new Date("2026-12-30T00:10:00.000Z");
const YESTERDAY = "2026-12-29T00:10:00.000Z";

function product(over: Partial<Product> & { endsOn?: string | null } = {}): Product {
  const { endsOn = null, ...rest } = over;
  const { imagePath: _i, ...base } = newProduct();
  return ProductSchema.parse({
    ...base,
    id: randomUUID(),
    status: "saved",
    mustBuy: false,
    mustBuyNote: null,
    mustBuyAt: null,
    deletedAt: null,
    createdAt: "2026-12-29T03:00:00.000Z",
    updatedAt: "2026-12-29T03:00:00.000Z",
    ...rest,
    discount: rest.discount ?? { ...base.discount, endsAt: endsOn && endOfDayKst(endsOn) },
  });
}
const kinds = (list: Product[], sent: Parameters<typeof pickEmailAlerts>[1] = [], now = NOW) =>
  pickEmailAlerts(list, sent, now).map((p) => [p.product.id, p.kind]);

describe("§8.13 MAIL-2 할인이 끝나가요", () => {
  it.each([
    ["2026-12-30", 0],
    ["2026-12-31", 1],
  ])("MAIL-2 할인 마지막 날이 %s이면 보낸다(남은 날 %i)", (endsOn, daysLeft) => {
    const [pick] = pickEmailAlerts([product({ endsOn })], [], NOW);
    expect(pick).toMatchObject({ kind: "sale_ending", endsOn, daysLeft });
  });

  it("MAIL-2 이틀 이상 남았거나, 끝났거나, 종료일을 모르면 보내지 않는다", () => {
    expect(kinds([product({ endsOn: "2027-01-01" }), product({ endsOn: "2026-12-29" }), product()])).toEqual([]);
  });

  it("MAIL-2 할인 중이 아니면 종료일이 남아 있어도 보내지 않는다", () => {
    const p = product({ endsOn: "2026-12-31" });
    expect(kinds([{ ...p, discount: { ...p.discount, isOnSale: false } }])).toEqual([]);
  });

  it("MAIL-2 0시에 끝나는 할인은 전날이 마지막 날이다", () => {
    const midnight = "2026-12-31T15:00:00.000Z"; // 2027-01-01 00:00 KST
    expect(lastSaleDay(midnight)).toBe("2026-12-31");
    const p = product();
    expect(pickEmailAlerts([{ ...p, discount: { ...p.discount, endsAt: midnight } }], [], NOW)).toMatchObject([{ daysLeft: 1 }]);
  });
});

describe("§8.13 MAIL-3 이 상품은 어때요?", () => {
  it.each([
    ["2026-12-28", false],
    ["2026-12-27", true],
    ["2026-12-26", true],
    ["2026-12-25", true],
    ["2026-12-24", false],
  ])("MAIL-3 %s에 담은 상품: 보냄=%s (3일 뒤, 늦으면 이틀 안에)", (day, sends) => {
    const p = product({ createdAt: `${day}T03:00:00.000Z` });
    expect(kinds([p])).toEqual(sends ? [[p.id, "saved_reminder"]] : []);
  });

  it("MAIL-3 날짜는 KST로 센다: 27일 0시 30분(KST)은 27일, 26일 23시 30분은 26일", () => {
    const pick = (createdAt: string) => pickEmailAlerts([product({ createdAt })], [], NOW)[0];
    expect(pick("2026-12-26T15:30:00.000Z")).toMatchObject({ daysAgo: 3 });
    expect(pick("2026-12-26T14:30:00.000Z")).toMatchObject({ daysAgo: 4 });
  });
});

describe("§8.13 MAIL-4·5 대상과 순서", () => {
  const old = "2026-12-27T03:00:00.000Z";

  it("MAIL-4 샀거나 포기했거나 삭제한 상품은 뺀다", () => {
    expect(
      kinds([
        product({ createdAt: old, status: "purchased" }),
        product({ createdAt: old, status: "dropped" }),
        product({ createdAt: old, deletedAt: "2026-12-28T00:00:00.000Z" }),
        product({ endsOn: "2026-12-31", status: "purchased" }),
      ]),
    ).toEqual([]);
  });

  it("MAIL-4 두 조건이 겹치면 할인 알림만 보낸다", () => {
    const p = product({ createdAt: old, endsOn: "2026-12-31" });
    expect(kinds([p])).toEqual([[p.id, "sale_ending"]]);
  });

  it("MAIL-4 하루에 3통까지: 오늘 끝나는 할인 → 내일 끝나는 할인 → 저장 알림, 같으면 무조건 살 것 먼저", () => {
    const reminder = product({ createdAt: old, mustBuy: true });
    const tomorrow = product({ endsOn: "2026-12-31" });
    const tomorrowStar = product({ endsOn: "2026-12-31", mustBuy: true });
    const today = product({ endsOn: "2026-12-30" });
    expect(MAX_EMAILS_PER_DAY).toBe(3);
    expect(kinds([reminder, tomorrow, tomorrowStar, today]).map(([id]) => id)).toEqual([today.id, tomorrowStar.id, tomorrow.id]);
  });

  it("MAIL-5 같은 상품에 같은 알림은 한 번만, 할인 알림을 받은 상품에는 저장 알림도 보내지 않는다", () => {
    const a = product({ endsOn: "2026-12-30" });
    const b = product({ createdAt: old });
    const c = product({ createdAt: old });
    const sent = [
      { productId: a.id, kind: "sale_ending" as const, at: YESTERDAY },
      { productId: b.id, kind: "saved_reminder" as const, at: YESTERDAY },
      { productId: c.id, kind: "sale_ending" as const, at: YESTERDAY },
    ];
    expect(kinds([a, b, c], sent)).toEqual([]);
  });

  it("MAIL-5 저장 알림을 받은 상품도 할인이 끝나갈 때는 알린다", () => {
    const p = product({ createdAt: old, endsOn: "2026-12-31" });
    expect(kinds([p], [{ productId: p.id, kind: "saved_reminder", at: YESTERDAY }])).toEqual([[p.id, "sale_ending"]]);
  });
});
