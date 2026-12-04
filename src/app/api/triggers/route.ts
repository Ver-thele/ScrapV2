import { TriggerCreateSchema, type TriggerResponse } from "@/domain/alert";
import { getAlertService } from "@/server/alerts";
import { getDeviceId } from "@/server/currentDevice";
import { errorResponse, json } from "@/server/http";
import { UserInputError } from "@/server/products/service";

export const dynamic = "force-dynamic";

/** SPEC §9 POST /api/triggers {text, date?} → 201 {trigger}. 날짜를 못 읽거나 지난 날짜면 400(SCH-1). */
export async function POST(req: Request) {
  try {
    const deviceId = await getDeviceId();
    const parsed = TriggerCreateSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) throw new UserInputError("일정을 이해하지 못했어요.");
    const trigger = await getAlertService().addTrigger(deviceId, parsed.data.text, parsed.data.date);
    const body: TriggerResponse = { trigger };
    return json(body, 201);
  } catch (e) {
    return errorResponse(e, "api/triggers POST");
  }
}
