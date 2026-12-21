import { getAccountService } from "@/server/auth";
import { CROSS_SITE_MESSAGE, currentDeviceOrNull, setDeviceCookie, isCrossSite } from "@/server/auth/session";
import { errorResponse, json } from "@/server/http";

export const dynamic = "force-dynamic";

/** SPEC §4.1 POST /api/auth/reset {tokenHash, password} → {ok: true, merged}. 새 비밀번호로 바꾸고 바로 로그인한다. */
export async function POST(req: Request) {
  if (isCrossSite(req)) return json({ error: CROSS_SITE_MESSAGE }, 403);
  try {
    const result = await getAccountService().resetPassword(await currentDeviceOrNull(), await req.json().catch(() => null));
    return setDeviceCookie(json({ ok: true, merged: result.merged }), result.deviceId);
  } catch (e) {
    return errorResponse(e, "api/auth/reset");
  }
}
