import { getAccountService } from "@/server/auth";
import { CROSS_SITE_MESSAGE, setDeviceCookie, isCrossSite } from "@/server/auth/session";
import { json } from "@/server/http";

export const dynamic = "force-dynamic";

/** SPEC §4.1 POST /api/auth/logout → {ok: true}. 이 브라우저는 빈 새 저장함을 쓴다. 계정 저장함은 그대로 남는다. */
export async function POST(req: Request) {
  if (isCrossSite(req)) return json({ error: CROSS_SITE_MESSAGE }, 403);
  return setDeviceCookie(json({ ok: true }), getAccountService().logOut());
}
