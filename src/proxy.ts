import type { NextRequest } from "next/server";
import { isDeviceCode, SID_COOKIE, withSid } from "@/server/device";

/** SPEC §4: 쿠키가 없는 요청에 sid 쿠키를 발급한다. DB는 여기서 건드리지 않는다. */
export function proxy(request: NextRequest) {
  // SPEC §7.2 실기기 확인: 설치된 웹앱의 공유(POST /share)에 sid 쿠키가 실리는지 Vercel 로그로 본다.
  // 안 실리면 아래에서 새 sid가 발급돼 상품이 새 기기에 들어가므로, 있었는지 여부만 남긴다(값은 남기지 않는다).
  if (request.method === "POST" && request.nextUrl.pathname === "/share") {
    const had = isDeviceCode(request.cookies.get(SID_COOKIE)?.value);
    console.log(`[share] sid 쿠키 ${had ? "있음" : "없음"}`);
  }
  return withSid(request, { secure: process.env.NODE_ENV === "production" });
}

export const config = {
  matcher: [
    // 제외: /api/ingest(아이폰 단축어, x-scrap-code 헤더 방식), Next 정적 파일, 공개 파일(아이콘·manifest·sw.js 등)
    "/((?!api/ingest|_next/static|_next/image|favicon\\.ico|sw\\.js|manifest\\.webmanifest|.*\\.(?:png|jpg|jpeg|gif|webp|svg|ico|woff2?)$).*)",
  ],
};
