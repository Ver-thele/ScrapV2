/**
 * 알림 계산(순수 함수). 조회할 때마다 상품·일정·확인 기록으로 다시 계산한다(크론·푸시 없음, NOTI-3).
 * - 일정 알림(SCH-4): 이전 src/modules/b/alerts.ts 이식, 날짜는 kst.ts
 * - 무조건 살 것 알림(MB-3~MB-6)
 * - 정리 카드(CLN-1): 이전 src/modules/b/cleanupCards.ts 이식
 * - 배지(NOTI-2)
 */
import type { Badge, MustBuyAlert, MustBuyReason, ScheduleAlert, Trigger } from "@/domain/alert";
import type { Product } from "@/domain/product";
import { daysBetweenKst, formatKst, todayKst, toKstYmd } from "./kst";
import { recommendForEvent } from "./recommend";
import { findOccasion, occasionInterpretation } from "./schedule";

/** MB-3 (a): 할인 종료까지 이 일수 이하. */
export const MUST_BUY_ENDING_DAYS = 3;
/** CLN-1: 할인 종료까지 이 시간 이내면 정리 카드. */
export const CLEANUP_HOURS = 24;

const HOUR_MS = 60 * 60 * 1000;

// ─────────────────────────────────────────────────────────────
// SCH-4 일정 알림
// ─────────────────────────────────────────────────────────────

/** 지난 일정은 빼고 날짜순. due = 일정 7일 전(notifyOn)부터. */
export function buildScheduleAlerts(
  triggers: readonly Trigger[],
  products: readonly Product[],
  now: Date = new Date(),
): ScheduleAlert[] {
  const today = todayKst(now);
  return triggers
    .filter((t) => t.date >= today)
    .map((t) => {
      // 저장된 해석(SCH-1)이 없으면(0003 이전 일정) 원문을 규칙으로 읽는다
      const interpretation = t.interpretation ?? occasionInterpretation(findOccasion(t.text));
      const daysLeft = daysBetweenKst(today, t.date);
      const when = daysLeft === 0 ? "오늘이에요" : `${daysLeft}일 남았어요`;
      return {
        trigger: t,
        daysLeft,
        due: t.notifyOn <= today,
        occasionLabel: interpretation.occasion,
        headline: `${formatKst(t.date)} ${t.title}까지 ${when}`,
        items: recommendForEvent(products, { date: t.date, interpretation }, now),
      };
    })
    .sort((a, b) => a.trigger.date.localeCompare(b.trigger.date) || a.trigger.createdAt.localeCompare(b.trigger.createdAt));
}

/** 지금 볼 알림 / 예정된 알림 / 확인한 알림(NOTI-1 순서의 세 묶음). */
export function splitScheduleAlerts(list: readonly ScheduleAlert[]) {
  return {
    now: list.filter((a) => a.due && !a.trigger.dismissed),
    later: list.filter((a) => !a.due),
    seen: list.filter((a) => a.due && a.trigger.dismissed),
  };
}

// ─────────────────────────────────────────────────────────────
// MB-3~MB-6 무조건 살 것 알림
// ─────────────────────────────────────────────────────────────

/** MB-4 알림 키. */
export function mustBuyAlertKey(productId: string, reason: MustBuyReason, endsOn: string | null): string {
  return `mustbuy:${productId}:${reason}:${endsOn ?? "none"}`;
}

const KEY_RE = /^mustbuy:([0-9a-f-]{36}):(a|b):(\d{4}-\d{2}-\d{2}|none)$/i;

/** 키에서 상품 id를 꺼낸다. 형식이 틀리면 null. */
export function productIdOfAlertKey(key: string): string | null {
  return KEY_RE.exec(key)?.[1] ?? null;
}

/** MB-3: 이 상품이 지금 알림 대상이면 이유와 종료일. 끝난 할인은 할인 중이 아니다. */
export function mustBuyAlertFor(p: Product, now: Date = new Date()): Omit<MustBuyAlert, "product"> | null {
  if (!p.mustBuy || p.status !== "saved" || p.deletedAt !== null || !p.discount.isOnSale) return null;
  const { endsAt } = p.discount;
  if (endsAt === null) {
    return { key: mustBuyAlertKey(p.id, "b", null), reason: "b", endsOn: null, text: "할인 중 · 종료일 미정" };
  }
  if (Date.parse(endsAt) < now.getTime()) return null;
  const endsOn = toKstYmd(endsAt);
  const days = daysBetweenKst(todayKst(now), endsOn);
  if (days <= MUST_BUY_ENDING_DAYS) {
    const text = days <= 0 ? "할인 오늘 종료" : `할인 ${days}일 후 종료`;
    return { key: mustBuyAlertKey(p.id, "a", endsOn), reason: "a", endsOn, text };
  }
  return { key: mustBuyAlertKey(p.id, "b", endsOn), reason: "b", endsOn, text: `할인 중 · ${formatKst(endsOn)} 종료` };
}

/**
 * MB-3·MB-6: active = 확인하지 않은 알림(이유 a 먼저, 종료 임박순, 종료일 미정은 뒤),
 * waiting = 알림이 없는 결정 대기 무조건 살 것(할인 소식을 기다리는 중). 확인한 알림은 둘 다에 넣지 않는다.
 */
export function buildMustBuyAlerts(
  products: readonly Product[],
  dismissedKeys: ReadonlySet<string>,
  now: Date = new Date(),
): { active: MustBuyAlert[]; waiting: Product[] } {
  const active: MustBuyAlert[] = [];
  const waiting: Product[] = [];
  for (const p of products) {
    if (!p.mustBuy || p.status !== "saved" || p.deletedAt !== null) continue;
    const alert = mustBuyAlertFor(p, now);
    if (!alert) waiting.push(p);
    else if (!dismissedKeys.has(alert.key)) active.push({ ...alert, product: p });
  }
  active.sort(
    (x, y) =>
      x.reason.localeCompare(y.reason) ||
      (x.endsOn ?? "9999-99-99").localeCompare(y.endsOn ?? "9999-99-99") ||
      (y.product.mustBuyAt ?? "").localeCompare(x.product.mustBuyAt ?? ""),
  );
  waiting.sort((x, y) => (y.mustBuyAt ?? "").localeCompare(x.mustBuyAt ?? "") || y.createdAt.localeCompare(x.createdAt));
  return { active, waiting };
}

// ─────────────────────────────────────────────────────────────
// CLN-1 정리 카드
// ─────────────────────────────────────────────────────────────

/** 결정 대기 + 할인 중 + 종료까지 24시간 이내. 무조건 살 것 먼저, 그다음 임박순. */
export function buildCleanupCards(products: readonly Product[], now: Date = new Date()): Product[] {
  const nowMs = now.getTime();
  return products
    .filter((p) => {
      if (p.status !== "saved" || p.deletedAt !== null || !p.discount.isOnSale || !p.discount.endsAt) return false;
      const ms = Date.parse(p.discount.endsAt) - nowMs;
      return ms >= 0 && ms <= CLEANUP_HOURS * HOUR_MS;
    })
    .sort((a, b) => Number(b.mustBuy) - Number(a.mustBuy) || a.discount.endsAt!.localeCompare(b.discount.endsAt!));
}

// ─────────────────────────────────────────────────────────────
// NOTI-2 배지
// ─────────────────────────────────────────────────────────────

export function countBadge(mustBuyActive: readonly MustBuyAlert[], schedule: readonly ScheduleAlert[], cards: readonly Product[]): Badge {
  return {
    alerts: mustBuyActive.length + splitScheduleAlerts(schedule).now.length,
    cards: cards.length,
  };
}
