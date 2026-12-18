/**
 * 알림·일정·정리 카드의 도메인 타입(SPEC §8.3 MB-3~6, §8.5, §8.6, §8.7, §9).
 * 달력 날짜는 KST "YYYY-MM-DD" 문자열, 시각은 ISO(UTC).
 */
import { z } from "zod";
import { isYmd } from "@/lib/kst";
import { FormalitySchema, MainCategorySchema, ProductSchema } from "./product";

export const YmdSchema = z.string().refine(isYmd, { message: "날짜 형식이 올바르지 않아요 (YYYY-MM-DD)" });

/**
 * SCH-1 일정 해석(Haiku, 실패하면 규칙). 일정을 저장할 때 한 번 만들어 triggers.interpretation(jsonb)에 둔다.
 * 추천(SCH-3)은 이 값으로 상품을 고른다. 모두 비어 있으면 결정 대기 상품 전부가 후보.
 */
export const TriggerInterpretationSchema = z.object({
  /** 행사 이름(예: "캠핑", "결혼식"). 화면의 이유 칩·라벨에 쓴다 */
  occasion: z.string().nullable(),
  /** 이 일정에 필요한 상품의 분류. sub가 null이면 대분류만 */
  categories: z.array(z.object({ main: MainCategorySchema, sub: z.string().nullable() })),
  /** 상품 이름에서 찾을 낱말(예: "텐트", "하객룩") */
  keywords: z.array(z.string()),
  /** 옷이면 어울리는 격식(앞쪽일수록 잘 맞음) */
  formality: z.array(FormalitySchema),
  /** 옷이면 어울리는 스타일 태그 */
  styleTags: z.array(z.string()),
});
export type TriggerInterpretation = z.infer<typeof TriggerInterpretationSchema>;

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
  /** SCH-1 해석 결과. 0003 이전에 만든 일정은 없다(null) → 원문 규칙으로 추천 */
  interpretation: TriggerInterpretationSchema.nullable().optional(),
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
/** PATCH /api/triggers/:id {dismissed} | {date}(SCH-5 날짜 고치기) */
export const TriggerPatchSchema = z.union([
  z.object({ dismissed: z.boolean() }).strict(),
  z.object({ date: z.string() }).strict(),
]);

export const TriggerResponseSchema = z.object({ trigger: TriggerSchema });
export type TriggerResponse = z.infer<typeof TriggerResponseSchema>;
