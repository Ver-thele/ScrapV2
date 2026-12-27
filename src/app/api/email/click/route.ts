import { CROSS_SITE_MESSAGE, currentDeviceOrNull, isCrossSite } from "@/server/auth/session";
import { getEmailAlertService } from "@/server/email";
import { errorResponse, json } from "@/server/http";

export const dynamic = "force-dynamic";

/** SPEC §8.13 MAIL-7 POST /api/email/click {id} → {href}. /mail 화면이 열릴 때 부른다. */
export async function POST(req: Request) {
  if (isCrossSite(req)) return json({ error: CROSS_SITE_MESSAGE }, 403);
  try {
    return json(await getEmailAlertService().click(await currentDeviceOrNull(), await req.json().catch(() => null)));
  } catch (e) {
    return errorResponse(e, "api/email/click POST");
  }
}
