import type { ProductResponse } from "@/domain/product";
import { getDeviceId } from "@/server/currentDevice";
import { errorResponse, json } from "@/server/http";
import { getProductService } from "@/server/products";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

/** SPEC §9 POST /api/trash/:id/restore → 복원(TR-1 되돌리기, TR-3). 휴지통에 없으면 404. */
export async function POST(_req: Request, { params }: Ctx) {
  const { id } = await params;
  try {
    const deviceId = await getDeviceId();
    const body: ProductResponse = { product: await getProductService().restoreFromTrash(deviceId, id) };
    return json(body);
  } catch (e) {
    return errorResponse(e, "api/trash/:id/restore POST");
  }
}
