/**
 * SPEC §4 기기 코드(sid 쿠키). 프록시에서 쓰므로 DB·next/headers를 import하지 않는다.
 * 쿠키 이름과 방식은 One-way door(SPEC §2).
 * 기기 코드는 비밀번호처럼 다룬다: 로그·에러에 남기지 않는다.
 */
import { NextResponse, type NextRequest } from "next/server";
import { DeviceCodeSchema, type DeviceCode } from "@/domain/device";

export const SID_COOKIE = "sid";
export const SID_MAX_AGE_SECONDS = 400 * 24 * 60 * 60;

export function isDeviceCode(value: unknown): value is DeviceCode {
  return DeviceCodeSchema.safeParse(value).success;
}

export function sidCookieOptions(secure: boolean) {
  return {
    httpOnly: true,
    secure,
    sameSite: "lax" as const,
    path: "/",
    maxAge: SID_MAX_AGE_SECONDS,
  };
}

/**
 * 올바른 sid가 없으면 새로 발급한다. 발급한 값은 응답 Set-Cookie와 함께
 * 요청 쿠키에도 넣어 넘겨서, 같은 요청의 서버 컴포넌트·라우트가 바로 읽을 수 있게 한다.
 */
export function withSid(request: NextRequest, opts: { secure: boolean }): NextResponse {
  if (isDeviceCode(request.cookies.get(SID_COOKIE)?.value)) return NextResponse.next();

  const sid = crypto.randomUUID();
  request.cookies.set(SID_COOKIE, sid);
  const response = NextResponse.next({ request: { headers: request.headers } });
  response.cookies.set(SID_COOKIE, sid, sidCookieOptions(opts.secure));
  return response;
}
