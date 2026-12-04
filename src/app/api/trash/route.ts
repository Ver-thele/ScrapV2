import type { ProductListResponse } from "@/domain/product";
import { getDeviceId } from "@/server/currentDevice";
import { errorResponse, json } from "@/server/http";
import { getProductService } from "@/server/products";

export const dynamic = "force-dynamic";

/** SPEC §9 GET /api/trash → 휴지통 상품, 최근 삭제 순(TR-3). 조회할 때 30일 지난 것은 정리한다(TR-4). */
export async function GET(_req: Request) {
  try {
    const deviceId = await getDeviceId();
    const body: ProductListResponse = { products: await getProductService().listTrash(deviceId) };
    return json(body);
  } catch (e) {
    return errorResponse(e, "api/trash GET");
  }
}

/** SPEC §9 DELETE /api/trash → 휴지통 비우기(TR-3). 지운 개수를 알려 준다. */
export async function DELETE(_req: Request) {
  try {
    const deviceId = await getDeviceId();
    return json({ removed: await getProductService().emptyTrash(deviceId) });
  } catch (e) {
    return errorResponse(e, "api/trash DELETE");
  }
}
