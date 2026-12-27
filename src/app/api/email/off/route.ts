import { getEmailAlertService } from "@/server/email";
import { errorResponse, json } from "@/server/http";

export const dynamic = "force-dynamic";

/**
 * SPEC §8.13 MAIL-8 알림 끄기. 로그인하지 않아도 된다.
 * - /mail/off 화면의 [알림 끄기]: JSON {token}
 * - 메일 앱의 [수신 거부](RFC 8058): 주소의 ?t=<토큰> + 폼 본문. 메일 서비스가 대신 보내서 Origin을 검사하지 않는다.
 * GET은 받지 않는다: 메일 검사 프로그램이 링크를 미리 열어도 꺼지지 않게.
 */
export async function POST(req: Request) {
  try {
    const token = new URL(req.url).searchParams.get("t");
    await getEmailAlertService().off(token !== null ? { token } : await req.json().catch(() => null));
    return json({ ok: true });
  } catch (e) {
    return errorResponse(e, "api/email/off POST");
  }
}
