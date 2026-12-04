import { TriggerPatchSchema, type TriggerResponse } from "@/domain/alert";
import { getAlertService } from "@/server/alerts";
import { getDeviceId } from "@/server/currentDevice";
import { errorResponse, json } from "@/server/http";
import { UserInputError } from "@/server/products/service";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

/** SPEC §9 PATCH /api/triggers/:id {dismissed} → 확인·다시 보기(SCH-4). 다른 기기의 일정은 404. */
export async function PATCH(req: Request, { params }: Ctx) {
  const { id } = await params;
  try {
    const deviceId = await getDeviceId();
    const parsed = TriggerPatchSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) throw new UserInputError("바꿀 내용을 이해하지 못했어요.");
    const trigger = await getAlertService().setTriggerDismissed(deviceId, id, parsed.data.dismissed);
    const body: TriggerResponse = { trigger };
    return json(body);
  } catch (e) {
    return errorResponse(e, "api/triggers/:id PATCH");
  }
}

/** SPEC §9 DELETE /api/triggers/:id → 일정 지우기(SCH-4). */
export async function DELETE(_req: Request, { params }: Ctx) {
  const { id } = await params;
  try {
    const deviceId = await getDeviceId();
    await getAlertService().removeTrigger(deviceId, id);
    return json({ ok: true });
  } catch (e) {
    return errorResponse(e, "api/triggers/:id DELETE");
  }
}
