import { getDeviceId } from "@/server/currentDevice";
import { errorResponse, json } from "@/server/http";
import { getProductService } from "@/server/products";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

/** SPEC §9 DELETE /api/trash/:id → 영구 삭제(Storage 썸네일 포함, TR-3). 휴지통에 없으면 404. */
export async function DELETE(_req: Request, { params }: Ctx) {
  const { id } = await params;
  try {
    const deviceId = await getDeviceId();
    await getProductService().deleteForever(deviceId, id);
    return json({ ok: true });
  } catch (e) {
    return errorResponse(e, "api/trash/:id DELETE");
  }
}
