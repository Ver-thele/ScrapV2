import { afterEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { unstable_doesMiddlewareMatch } from "next/experimental/testing/server";
import { isDeviceCode, SID_COOKIE, SID_MAX_AGE_SECONDS, withSid } from "@/server/device";
import { config, proxy } from "@/proxy";

const VALID = "3f2b8c1e-6a4d-4f7e-9b2a-1c3d5e7f9a0b";

function req(path: string, cookie?: string) {
  const headers = new Headers();
  if (cookie) headers.set("cookie", cookie);
  return new NextRequest(`https://scrap.example${path}`, { headers });
}

describe("§4 기기 코드 형식", () => {
  it("§4 UUID만 기기 코드로 인정", () => {
    expect(isDeviceCode(VALID)).toBe(true);
    expect(isDeviceCode("abc")).toBe(false);
    expect(isDeviceCode("")).toBe(false);
    expect(isDeviceCode(undefined)).toBe(false);
  });

  it("§4 쿠키 이름은 sid, Max-Age 400일", () => {
    expect(SID_COOKIE).toBe("sid");
    expect(SID_MAX_AGE_SECONDS).toBe(400 * 24 * 60 * 60);
  });
});

describe("§4 프록시가 sid 쿠키를 발급한다", () => {
  it("§4 쿠키가 없으면 새 UUID를 HttpOnly·SameSite=Lax·Path=/·400일로 발급", () => {
    const res = proxy(req("/saved"));
    const c = res.cookies.get(SID_COOKIE);
    expect(c).toBeDefined();
    expect(isDeviceCode(c!.value)).toBe(true);
    expect(c!.httpOnly).toBe(true);
    expect(c!.sameSite).toBe("lax");
    expect(c!.path).toBe("/");
    expect(c!.maxAge).toBe(SID_MAX_AGE_SECONDS);
  });

  it("§4 발급한 sid를 같은 요청의 서버 코드도 읽을 수 있게 요청 쿠키로 넘긴다", () => {
    const res = proxy(req("/settings", "other=1"));
    const sid = res.cookies.get(SID_COOKIE)!.value;
    const forwarded = res.headers.get("x-middleware-request-cookie") ?? "";
    expect(forwarded).toContain(`${SID_COOKIE}=${sid}`);
    expect(forwarded).toContain("other=1");
  });

  it("§4 production에서는 Secure", () => {
    const res = withSid(req("/saved"), { secure: true });
    expect(res.cookies.get(SID_COOKIE)!.secure).toBe(true);
  });

  it("§4 올바른 sid가 있으면 그대로 두고 새로 발급하지 않는다", () => {
    const res = proxy(req("/saved", `${SID_COOKIE}=${VALID}`));
    expect(res.cookies.get(SID_COOKIE)).toBeUndefined();
  });

  it("§4 형식이 틀린 sid는 새로 발급한다", () => {
    const res = proxy(req("/saved", `${SID_COOKIE}=hacked`));
    const c = res.cookies.get(SID_COOKIE);
    expect(c).toBeDefined();
    expect(c!.value).not.toBe("hacked");
    expect(isDeviceCode(c!.value)).toBe(true);
  });

  it("§4 요청마다 다른 코드를 만든다", () => {
    const a = proxy(req("/saved")).cookies.get(SID_COOKIE)!.value;
    const b = proxy(req("/saved")).cookies.get(SID_COOKIE)!.value;
    expect(a).not.toBe(b);
  });
});

describe("§4 프록시 matcher", () => {
  const match = (url: string) => unstable_doesMiddlewareMatch({ config, url });

  it("§4 화면과 API에는 프록시가 돈다", () => {
    expect(match("/")).toBe(true);
    expect(match("/saved")).toBe(true);
    expect(match("/settings")).toBe(true);
    expect(match("/api/me")).toBe(true);
    expect(match("/share")).toBe(true);
  });

  it("§4 /api/ingest(단축어, 헤더 방식)와 정적 파일에는 돌지 않는다", () => {
    expect(match("/api/ingest")).toBe(false);
    expect(match("/_next/static/chunks/app.js")).toBe(false);
    expect(match("/_next/image")).toBe(false);
    expect(match("/favicon.ico")).toBe(false);
    expect(match("/icon-192.png")).toBe(false);
    expect(match("/sw.js")).toBe(false);
    expect(match("/manifest.webmanifest")).toBe(false);
  });
});

describe("§7.2 /share 요청에 sid 쿠키가 실렸는지 로그로 남긴다", () => {
  afterEach(() => vi.restoreAllMocks());

  function post(path: string, cookie?: string) {
    const headers = new Headers();
    if (cookie) headers.set("cookie", cookie);
    return new NextRequest(`https://scrap.example${path}`, { method: "POST", headers });
  }

  it("§7.2 쿠키가 있으면 '있음', 값은 로그에 없다", () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    proxy(post("/share", `${SID_COOKIE}=${VALID}`));
    expect(log).toHaveBeenCalledWith("[share] sid 쿠키 있음");
    expect(JSON.stringify(log.mock.calls)).not.toContain(VALID);
  });

  it("§7.2 쿠키가 없으면 '없음'", () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    proxy(post("/share"));
    expect(log).toHaveBeenCalledWith("[share] sid 쿠키 없음");
  });

  it("§7.2 /share POST가 아니면 남기지 않는다", () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    proxy(req("/saved"));
    expect(log).not.toHaveBeenCalled();
  });
});
