import type { AlertsResponse } from "@/domain/alert";
import { getAlertService } from "@/server/alerts";
import { getDeviceId } from "@/server/currentDevice";
import { errorResponse, json } from "@/server/http";

export const dynamic = "force-dynamic";

/**
 * SPEC §9 GET /api/alerts → {mustBuy: {active, waiting}, schedule, badge}.
 * 알림 화면과 배지(NOTI-2)를 이 응답 하나로 채운다. 조회할 때 서버에서 계산한다(NOTI-3).
 */
export async function GET(_req: Request) {
  try {
    const deviceId = await getDeviceId();
    const body: AlertsResponse = await getAlertService().overview(deviceId);
    return json(body);
  } catch (e) {
    return errorResponse(e, "api/alerts GET");
  }
}
