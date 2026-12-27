/** 이메일 알림의 도메인 타입(SPEC §8.13 MAIL). 이메일 주소는 Supabase Auth만 보관한다(SPEC §2). */
import { z } from "zod";

/** sale_ending = "할인이 끝나가요", saved_reminder = "이 상품은 어때요?" */
export const EMAIL_ALERT_KINDS = ["sale_ending", "saved_reminder"] as const;
export const EmailAlertKindSchema = z.enum(EMAIL_ALERT_KINDS);
export type EmailAlertKind = z.infer<typeof EmailAlertKindSchema>;

/** 알림을 끈 곳: 메일의 끄기 링크 · 설정 화면. */
export const EmailOffFromSchema = z.enum(["mail", "settings"]);
export type EmailOffFrom = z.infer<typeof EmailOffFromSchema>;

/** POST /api/email/alerts {enabled} (MAIL-1) */
export const EmailAlertsRequestSchema = z.strictObject({ enabled: z.boolean() });
export const EmailAlertsResponseSchema = z.object({ enabled: z.boolean() });
export type EmailAlertsResponse = z.infer<typeof EmailAlertsResponseSchema>;

/** POST /api/email/click {id} (MAIL-7). id = 메일 링크(/mail?s=…)의 발송 번호 */
export const EmailClickRequestSchema = z.strictObject({ id: z.uuid() });
/** href가 null이면 이 브라우저는 그 저장함이 아니다(로그인 안내를 보여 준다). */
export const EmailClickResponseSchema = z.object({ href: z.string().startsWith("/").nullable() });
export type EmailClickResponse = z.infer<typeof EmailClickResponseSchema>;

/** POST /api/email/off {token} (MAIL-8). token = 메일 링크(/mail/off?t=…)의 값 */
export const EmailOffRequestSchema = z.strictObject({ token: z.uuid() });
export const EmailOffResponseSchema = z.object({ ok: z.literal(true) });

/** 예약 실행 결과(MAIL-6). 수만 담는다(이메일·기기 코드는 넣지 않는다). */
export type EmailRunResult = {
  /** 알림을 켠 계정 수 */
  recipients: number;
  sent: number;
  failed: number;
  /** 시간·발송 한도 때문에 다음 실행으로 미룸 */
  stoppedEarly: boolean;
};
