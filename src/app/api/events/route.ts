import { NextResponse } from "next/server";
import { ClientEventSchema, EVENT_BODY_MAX_BYTES } from "@/domain/event";
import { getDeviceId } from "@/server/currentDevice";
import { errorResponse, NO_STORE } from "@/server/http";
import { UserInputError } from "@/server/products/service";
import { getRepo } from "@/server/repo";

export const dynamic = "force-dynamic";

const INVALID = "이벤트 형식이 올바르지 않아요.";

/**
 * SPEC §8.12 POST /api/events {name: shop_opened | card_action, props} → 204 (LOG-5·6).
 * 이름·props는 ClientEventSchema만 받고(LOG-8), 서버가 기록하는 이벤트(product_saved 등)는 받지 않는다.
 */
export async function POST(req: Request) {
  try {
    const deviceId = await getDeviceId();
    const text = await req.text().catch(() => "");
    if (new TextEncoder().encode(text).length > EVENT_BODY_MAX_BYTES) throw new UserInputError(INVALID);
    let raw: unknown;
    try {
      raw = JSON.parse(text);
    } catch {
      throw new UserInputError(INVALID);
    }
    const parsed = ClientEventSchema.safeParse(raw);
    if (!parsed.success) throw new UserInputError(INVALID);
    await getRepo().events.record(deviceId, parsed.data);
    return new NextResponse(null, { status: 204, headers: NO_STORE });
  } catch (e) {
    return errorResponse(e, "api/events POST");
  }
}
