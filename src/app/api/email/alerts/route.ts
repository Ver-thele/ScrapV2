import { CROSS_SITE_MESSAGE, isCrossSite } from "@/server/auth/session";
import { getDeviceId } from "@/server/currentDevice";
import { emailAlertsReady, getEmailAlertService } from "@/server/email";
import { errorResponse, json } from "@/server/http";

export const dynamic = "force-dynamic";

/** SPEC §8.13 MAIL-1 POST /api/email/alerts {enabled} → {enabled}. 로그인한 저장함만 켤 수 있다. */
export async function POST(req: Request) {
  if (isCrossSite(req)) return json({ error: CROSS_SITE_MESSAGE }, 403);
  try {
    if (!emailAlertsReady()) return json({ error: "이메일 알림은 아직 준비 중이에요." }, 503);
    const deviceId = await getDeviceId();
    return json(await getEmailAlertService().setAlerts(deviceId, await req.json().catch(() => null)));
  } catch (e) {
    return errorResponse(e, "api/email/alerts POST");
  }
}
