import { getAccountService } from "@/server/auth";
import { CROSS_SITE_MESSAGE, currentDeviceOrNull, isCrossSite, setDeviceCookie } from "@/server/auth/session";
import { errorResponse, json } from "@/server/http";

export const dynamic = "force-dynamic";

/**
 * SPEC §4.1 ACC-1 POST /api/auth/signup {email, password} → {ok: true, merged}.
 * 확인 메일 없이 계정을 만들고 바로 로그인한다(sid 쿠키를 계정 저장함으로 바꾼다).
 */
export async function POST(req: Request) {
  if (isCrossSite(req)) return json({ error: CROSS_SITE_MESSAGE }, 403);
  try {
    const result = await getAccountService().signUp(await currentDeviceOrNull(), await req.json().catch(() => null));
    return setDeviceCookie(json({ ok: true, merged: result.merged }), result.deviceId);
  } catch (e) {
    return errorResponse(e, "api/auth/signup");
  }
}
