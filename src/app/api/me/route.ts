import { NextResponse } from "next/server";
import type { MeResponse } from "@/domain/device";
import { extractorMode, getEnv } from "@/lib/env";
import { getDeviceId, NoDeviceError } from "@/server/currentDevice";
import { RepoError } from "@/server/repo/types";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" };

/** SPEC §9 GET /api/me → {code, mode} */
export async function GET() {
  try {
    const code = await getDeviceId();
    const body: MeResponse = { code, mode: extractorMode(getEnv()) };
    return NextResponse.json(body, { headers: NO_STORE });
  } catch (e) {
    if (e instanceof NoDeviceError) return NextResponse.json({ error: e.message }, { status: 401, headers: NO_STORE });
    if (e instanceof RepoError) return NextResponse.json({ error: e.message }, { status: 503, headers: NO_STORE });
    console.error(`[api/me] 실패: ${e instanceof Error ? e.name : "unknown"}`);
    return NextResponse.json({ error: "잠시 후 다시 시도해 주세요." }, { status: 500, headers: NO_STORE });
  }
}
