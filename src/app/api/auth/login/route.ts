import { getAccountService } from "@/server/auth";
import { CROSS_SITE_MESSAGE, currentDeviceOrNull, setDeviceCookie, isCrossSite } from "@/server/auth/session";
import { errorResponse, json } from "@/server/http";

export const dynamic = "force-dynamic";

/**
 * SPEC §4.1 POST /api/auth/login {email, password} → {ok: true, merged}.
 * sid 쿠키를 계정 저장함으로 바꾸고, 이 브라우저에서 담아 둔 것은 계정 저장함으로 합친다.
 */
export async function POST(req: Request) {
  if (isCrossSite(req)) return json({ error: CROSS_SITE_MESSAGE }, 403);
  try {
    const result = await getAccountService().logIn(await currentDeviceOrNull(), await req.json().catch(() => null));
    return setDeviceCookie(json({ ok: true, merged: result.merged }), result.deviceId);
  } catch (e) {
    return errorResponse(e, "api/auth/login");
  }
}
