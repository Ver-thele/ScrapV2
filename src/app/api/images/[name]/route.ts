import { NextResponse } from "next/server";
import { getDeviceId } from "@/server/currentDevice";
import { errorResponse, json } from "@/server/http";
import { getRepo } from "@/server/repo";

export const dynamic = "force-dynamic";

/**
 * SPEC §5 GET /api/images/<uuid>.webp — 쿠키의 기기 폴더(<device_id>/)에 있는 썸네일만 내려준다.
 * 다른 기기의 파일은 없는 것(404)으로 다룬다.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ name: string }> }) {
  const { name } = await params;
  try {
    const deviceId = await getDeviceId();
    const data = await getRepo().images.read(deviceId, name);
    if (!data) return json({ error: "이미지를 찾을 수 없어요." }, 404);
    return new NextResponse(new Blob([data as Uint8Array<ArrayBuffer>], { type: "image/webp" }), {
      headers: { "Content-Type": "image/webp", "Cache-Control": "private, max-age=31536000, immutable" },
    });
  } catch (e) {
    return errorResponse(e, "api/images");
  }
}
