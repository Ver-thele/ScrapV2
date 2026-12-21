import { getAccountService } from "@/server/auth";
import { CROSS_SITE_MESSAGE, isCrossSite } from "@/server/auth/session";
import { errorResponse, json } from "@/server/http";

export const dynamic = "force-dynamic";

/** SPEC §4.1 POST /api/auth/forgot {email} → {ok: true}. 가입한 이메일인지는 알려 주지 않는다. */
export async function POST(req: Request) {
  if (isCrossSite(req)) return json({ error: CROSS_SITE_MESSAGE }, 403);
  try {
    await getAccountService().requestPasswordReset(await req.json().catch(() => null));
    return json({ ok: true });
  } catch (e) {
    return errorResponse(e, "api/auth/forgot");
  }
}
