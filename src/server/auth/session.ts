import "server-only";
import { cookies } from "next/headers";
import type { NextResponse } from "next/server";
import type { DeviceCode } from "@/domain/device";
import { APP_NAME } from "@/lib/brand";
import { isDeviceCode, SID_COOKIE, sidCookieOptions } from "@/server/device";

/** 지금 브라우저의 기기 코드. 없거나 형식이 틀리면 null(로그인은 기기 없이도 된다). */
export async function currentDeviceOrNull(): Promise<DeviceCode | null> {
  const sid = (await cookies()).get(SID_COOKIE)?.value;
  return isDeviceCode(sid) ? sid : null;
}

/** §4.1 로그인·로그아웃: sid 쿠키를 바꾼다(쿠키 이름·방식은 §4 그대로). */
export function setDeviceCookie(res: NextResponse, deviceId: DeviceCode): NextResponse {
  res.cookies.set(SID_COOKIE, deviceId, sidCookieOptions(process.env.NODE_ENV === "production"));
  return res;
}

/**
 * 다른 사이트에서 보낸 요청(로그인 CSRF)을 막는다: 브라우저는 POST에 Origin을 붙이므로 우리 주소가 아니면 거절한다.
 * Origin이 없는 요청(서버·테스트·단축어)은 쿠키가 없거나 직접 보낸 것이라 그대로 받는다.
 */
export function isCrossSite(req: Request): boolean {
  const origin = req.headers.get("origin");
  if (origin === null) return false;
  if (origin === "null") return true;
  try {
    const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? new URL(req.url).host;
    return new URL(origin).host !== host;
  } catch {
    return true;
  }
}

export const CROSS_SITE_MESSAGE = `다른 사이트에서 온 요청은 받지 않아요. ${APP_NAME} 화면에서 다시 시도해 주세요.`;
