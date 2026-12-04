/**
 * 알림·일정·정리 카드의 도메인 타입(SPEC §8.3 MB-3~6, §8.5, §8.6, §8.7, §9).
 * 달력 날짜는 KST "YYYY-MM-DD" 문자열, 시각은 ISO(UTC).
 */
import { z } from "zod";
import { isYmd } from "@/lib/kst";
import { ProductSchema } from "./product";

export const YmdSchema = z.string().refine(isYmd, { message: "날짜 형식이 올바르지 않아요 (YYYY-MM-DD)" });

/** 일정(triggers 행). */
export const TriggerSchema = z.object({
  id: z.string().min(1),
  /** 사용자가 적은 원문(예: "다음주 수요일 결혼식") */
  text: z.string().min(1),
  /** 날짜 표현을 뺀 이름(예: "결혼식") */
  title: z.string().min(1),
  /** 일정 날짜(KST) */
  date: YmdSchema,
  /** 알림을 띄우기 시작하는 날 = date - 7일 */
  notifyOn: YmdSchema,
  dismissed: z.boolean(),
  createdAt: z.iso.datetime({ offset: true }),
});
export type Trigger = z.infer<typeof TriggerSchema>;

/** SCH-3 추천 한 개. reasons = 이유 칩. */
export const RecommendationSchema = z.object({
  product: ProductSchema,
  score: z.number(),
  reasons: z.array(z.string()),
});
export type Recommendation = z.infer<typeof RecommendationSchema>;

/** SCH-4 일정 알림. */
export const ScheduleAlertSchema = z.object({
  trigger: TriggerSchema,
  /** 일정까지 남은 일수(0 = 오늘) */
  daysLeft: z.number().int().nonnegative(),
  /** 지금 볼 알림인지(notifyOn <= 오늘) */
  due: z.boolean(),
  occasionLabel: z.string().nullable(),
  /** "12월 9일 (수) 결혼식까지 6일 남았어요" */
  headline: z.string(),
  items: z.array(RecommendationSchema),
});
export type ScheduleAlert = z.infer<typeof ScheduleAlertSchema>;

/** MB-3 이유: a = 할인 종료까지 3일 이하, b = 할인 중(종료일 미정 포함). */
export const MustBuyReasonSchema = z.enum(["a", "b"]);
export type MustBuyReason = z.infer<typeof MustBuyReasonSchema>;

/** MB-3·MB-4 무조건 살 것 알림. */
export const MustBuyAlertSchema = z.object({
  /** mustbuy:<상품 id>:<a|b>:<종료일 YYYY-MM-DD 또는 none> */
  key: z.string().min(1),
  product: ProductSchema,
  reason: MustBuyReasonSchema,
  /** 할인 종료일(KST). 미정이면 null */
  endsOn: YmdSchema.nullable(),
  /** "할인 2일 후 종료" / "할인 오늘 종료" / "할인 중 · 종료일 미정" */
  text: z.string(),
});
export type MustBuyAlert = z.infer<typeof MustBuyAlertSchema>;

/** NOTI-2 배지. alerts = 알림 탭, cards = 정리 탭. */
export const BadgeSchema = z.object({
  alerts: z.number().int().nonnegative(),
  cards: z.number().int().nonnegative(),
});
export type Badge = z.infer<typeof BadgeSchema>;

/** GET /api/alerts (SPEC §9). */
export const AlertsResponseSchema = z.object({
  mustBuy: z.object({
    /** 확인하지 않은 알림, 이유 a 먼저 · 종료 임박순 */
    active: z.array(MustBuyAlertSchema),
    /** MB-6 할인 소식을 기다리는 중(알림 없는 결정 대기 무조건 살 것) */
    waiting: z.array(ProductSchema),
  }),
  /** 지난 일정은 빠진다. 날짜순. */
  schedule: z.array(ScheduleAlertSchema),
  badge: BadgeSchema,
});
export type AlertsResponse = z.infer<typeof AlertsResponseSchema>;

/** POST /api/alerts/dismiss */
export const DismissRequestSchema = z.object({ key: z.string().min(1).max(200) }).strict();

/** POST /api/triggers {text, date?} */
export const TriggerCreateSchema = z
  .object({ text: z.string().max(200), date: z.string().optional() })
  .strict();
/** PATCH /api/triggers/:id {dismissed} */
export const TriggerPatchSchema = z.object({ dismissed: z.boolean() }).strict();

export const TriggerResponseSchema = z.object({ trigger: TriggerSchema });
export type TriggerResponse = z.infer<typeof TriggerResponseSchema>;
