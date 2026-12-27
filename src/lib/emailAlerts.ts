/**
 * SPEC §8.13 이메일 알림: 오늘 보낼 상품 고르기(순수 함수, MAIL-2~5).
 * 날짜는 KST 달력 기준이다.
 */
import type { EmailAlertKind } from "@/domain/emailAlert";
import type { Product } from "@/domain/product";
import { daysBetweenKst, todayKst, toKstYmd } from "./kst";

/** MAIL-3: 담은 지 며칠 뒤에 보내는지. */
export const REMIND_AFTER_DAYS = 3;
/** MAIL-3: 예약 실행이 빠지거나 하루 한도에 걸리면 며칠 더 기다리는지. 그 뒤에는 보내지 않는다. */
export const REMIND_GRACE_DAYS = 2;
/** MAIL-4: 한 사람에게 하루에 보내는 메일 수. */
export const MAX_EMAILS_PER_DAY = 3;

export type EmailAlertPick =
  | { kind: "sale_ending"; product: Product; endsOn: string; daysLeft: 0 | 1 }
  | { kind: "saved_reminder"; product: Product; daysAgo: number };

/** at = 보낸 시각(ISO). */
export type SentEmail = { productId: string; kind: EmailAlertKind; at: string };

/** 할인의 마지막 날(KST). 0시에 끝나는 할인은 전날이 마지막 날이다. */
export function lastSaleDay(endsAt: string): string {
  return toKstYmd(new Date(Date.parse(endsAt) - 1000));
}

function saleEnding(p: Product, now: Date): Extract<EmailAlertPick, { kind: "sale_ending" }> | null {
  const { isOnSale, endsAt } = p.discount;
  if (!isOnSale || endsAt === null || Date.parse(endsAt) <= now.getTime()) return null;
  const endsOn = lastSaleDay(endsAt);
  const daysLeft = daysBetweenKst(todayKst(now), endsOn);
  return daysLeft === 0 || daysLeft === 1 ? { kind: "sale_ending", product: p, endsOn, daysLeft } : null;
}

const mustBuyFirst = (a: Product, b: Product) => Number(b.mustBuy) - Number(a.mustBuy);

/** 이 사람에게 오늘 보낼 알림. 상품 하나에 메일 한 통이고, 할인 알림이 먼저다. */
export function pickEmailAlerts(
  products: readonly Product[],
  sent: readonly SentEmail[],
  now: Date = new Date(),
): EmailAlertPick[] {
  const done = new Set(sent.map((s) => `${s.productId}:${s.kind}`));
  const today = todayKst(now);
  const sale: Extract<EmailAlertPick, { kind: "sale_ending" }>[] = [];
  const saved: Extract<EmailAlertPick, { kind: "saved_reminder" }>[] = [];

  for (const p of products) {
    if (p.status !== "saved" || p.deletedAt !== null) continue;
    // 할인 알림을 받은 상품에는 저장 알림을 또 보내지 않는다
    if (done.has(`${p.id}:sale_ending`)) continue;
    const ending = saleEnding(p, now);
    if (ending) {
      sale.push(ending);
      continue;
    }
    if (done.has(`${p.id}:saved_reminder`)) continue;
    const daysAgo = daysBetweenKst(toKstYmd(p.createdAt), today);
    if (daysAgo >= REMIND_AFTER_DAYS && daysAgo <= REMIND_AFTER_DAYS + REMIND_GRACE_DAYS) {
      saved.push({ kind: "saved_reminder", product: p, daysAgo });
    }
  }

  sale.sort((a, b) => a.daysLeft - b.daysLeft || mustBuyFirst(a.product, b.product) || a.product.id.localeCompare(b.product.id));
  // 오래 기다린 상품이 먼저(내일이면 기한이 지난다)
  saved.sort((a, b) => mustBuyFirst(a.product, b.product) || b.daysAgo - a.daysAgo || a.product.id.localeCompare(b.product.id));
  // 예약 실행이 하루에 두 번 돌아도 한도를 넘지 않게, 오늘 이미 보낸 수를 뺀다
  const sentToday = sent.filter((s) => toKstYmd(s.at) === today).length;
  return [...sale, ...saved].slice(0, Math.max(0, MAX_EMAILS_PER_DAY - sentToday));
}
