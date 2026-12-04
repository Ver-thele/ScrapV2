import type { NextRequest } from "next/server";
import { withSid } from "@/server/device";

/** SPEC §4: 쿠키가 없는 요청에 sid 쿠키를 발급한다. DB는 여기서 건드리지 않는다. */
export function proxy(request: NextRequest) {
  return withSid(request, { secure: process.env.NODE_ENV === "production" });
}

export const config = {
  matcher: [
    // 제외: /api/ingest(아이폰 단축어, x-scrap-code 헤더 방식), Next 정적 파일, 공개 파일(아이콘·manifest·sw.js 등)
    "/((?!api/ingest|_next/static|_next/image|favicon\\.ico|sw\\.js|manifest\\.webmanifest|.*\\.(?:png|jpg|jpeg|gif|webp|svg|ico|woff2?)$).*)",
  ],
};
