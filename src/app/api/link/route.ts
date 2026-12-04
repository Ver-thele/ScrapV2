import { DeviceCodeSchema, LinkRequestSchema } from "@/domain/device";
import { SID_COOKIE, sidCookieOptions } from "@/server/device";
import { errorResponse, json } from "@/server/http";
import { NotFoundError, UserInputError } from "@/server/products/service";
import { getRepo } from "@/server/repo";

export const dynamic = "force-dynamic";

/**
 * SPEC §4·§9 이어 쓰기. 다른 기기의 코드를 받아 이 브라우저의 sid 쿠키를 그 코드로 바꾼다.
 * 형식이 틀리면 400, 없는 코드면 404. 코드는 응답·로그·오류 문장에 담지 않는다.
 * 코드를 가진 사람은 그 저장함을 쓸 수 있다는 뜻이라, 비밀번호처럼 다루는 것은 사용자 몫이다(설정 화면 안내).
 */
export async function POST(req: Request) {
  try {
    const body = LinkRequestSchema.safeParse(await req.json().catch(() => null));
    const code = DeviceCodeSchema.safeParse(body.success ? body.data.code.trim() : null);
    if (!code.success) throw new UserInputError("기기 코드 형식이 맞지 않아요. 설정 화면에서 복사한 코드를 그대로 붙여넣어 주세요.");
    const deviceId = code.data.toLowerCase();

    const repo = getRepo();
    if (!(await repo.devices.exists(deviceId))) throw new NotFoundError("이 코드의 저장함을 찾지 못했어요. 코드를 다시 확인해 주세요.");
    await repo.devices.ensure(deviceId); // last_seen_at 갱신(하루 한 번)

    const res = json({ ok: true });
    res.cookies.set(SID_COOKIE, deviceId, sidCookieOptions(process.env.NODE_ENV === "production"));
    return res;
  } catch (e) {
    return errorResponse(e, "api/link");
  }
}
