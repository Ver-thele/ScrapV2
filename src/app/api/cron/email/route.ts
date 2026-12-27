import { createHash, timingSafeEqual } from "node:crypto";
import { getEnv } from "@/lib/env";
import { getEmailAlertService, getMailSender } from "@/server/email";
import { errorResponse, json } from "@/server/http";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

const digest = (s: string) => createHash("sha256").update(s).digest();

/** Vercel은 CRON_SECRET이 있으면 예약 실행에 Authorization: Bearer <값>을 붙인다. */
function allowed(req: Request, secret: string | undefined): boolean {
  const header = req.headers.get("authorization");
  return !!secret && !!header && timingSafeEqual(digest(header), digest(`Bearer ${secret}`));
}

/** SPEC §8.13 MAIL-6 GET /api/cron/email: vercel.json의 예약 실행이 하루 한 번 부른다. 응답·로그에는 수만 남긴다. */
export async function GET(req: Request) {
  try {
    if (!allowed(req, getEnv().CRON_SECRET)) return json({ error: "권한이 없어요." }, 401);
    const sender = getMailSender();
    if (!sender) return json({ error: "이메일 알림 설정이 끝나지 않았어요." }, 503);
    try {
      const result = await getEmailAlertService().run(sender.mailer, sender.siteUrl);
      console.log(`[email] 대상 ${result.recipients}명 · 보냄 ${result.sent} · 실패 ${result.failed}${result.stoppedEarly ? " · 중간에 멈춤" : ""}`);
      return json(result);
    } finally {
      sender.mailer.close();
    }
  } catch (e) {
    return errorResponse(e, "api/cron/email GET");
  }
}
