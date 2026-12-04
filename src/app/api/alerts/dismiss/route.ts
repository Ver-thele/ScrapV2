import { DismissRequestSchema } from "@/domain/alert";
import { getAlertService } from "@/server/alerts";
import { getDeviceId } from "@/server/currentDevice";
import { errorResponse, json } from "@/server/http";
import { UserInputError } from "@/server/products/service";

export const dynamic = "force-dynamic";

/** SPEC §9 POST /api/alerts/dismiss {key} → 무조건 살 것 알림 [확인](MB-4). 다른 기기·휴지통 상품의 키는 404. */
export async function POST(req: Request) {
  try {
    const deviceId = await getDeviceId();
    const parsed = DismissRequestSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) throw new UserInputError("알림 형식이 올바르지 않아요.");
    await getAlertService().dismiss(deviceId, parsed.data.key);
    return json({ ok: true });
  } catch (e) {
    return errorResponse(e, "api/alerts/dismiss POST");
  }
}
