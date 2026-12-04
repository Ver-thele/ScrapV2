import type { ProductListResponse } from "@/domain/product";
import { getAlertService } from "@/server/alerts";
import { getDeviceId } from "@/server/currentDevice";
import { errorResponse, json } from "@/server/http";

export const dynamic = "force-dynamic";

/** SPEC §9 GET /api/cards → 정리 카드(CLN-1): 결정 대기 + 할인 중 + 24시간 이내, 무조건 살 것 먼저 → 임박순. */
export async function GET(_req: Request) {
  try {
    const deviceId = await getDeviceId();
    const body: ProductListResponse = { products: await getAlertService().cards(deviceId) };
    return json(body);
  } catch (e) {
    return errorResponse(e, "api/cards GET");
  }
}
