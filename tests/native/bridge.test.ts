import { describe, expect, it, vi } from "vitest";
import { NativeResponseSchema, WatchSettingsSchema, nativeMethods } from "@/domain/native";
import { createNativeClient, type NativePort } from "@/lib/nativeBridge";
import { isAndroidAppUserAgent } from "@/lib/nativeApp";

/** 앱의 WebMessageListener 흉내: postMessage를 받으면 listener에게 응답을 돌려준다. */
function fakePort(respond: (req: { id: string; method: string; params: unknown }) => unknown): NativePort & { sent: string[] } {
  let listener: ((e: { data: unknown }) => void) | null = null;
  const sent: string[] = [];
  return {
    sent,
    postMessage(data: string) {
      sent.push(data);
      const req = JSON.parse(data);
      const res = respond(req);
      if (res !== undefined) queueMicrotask(() => listener?.({ data: JSON.stringify(res) }));
    },
    addEventListener(_type: "message", l: (e: { data: unknown }) => void) {
      listener = l;
    },
  };
}

describe("NAT-3 브리지 규약(src/domain/native.ts)", () => {
  it("NAT-3 감시 설정은 enabled·mode(ask|auto)·packages", () => {
    expect(WatchSettingsSchema.parse({ enabled: true, mode: "ask", packages: ["com.coupang.mobile"] }).mode).toBe("ask");
    expect(WatchSettingsSchema.safeParse({ enabled: true, mode: "later", packages: [] }).success).toBe(false);
  });

  it("NAT-3 응답은 {id, ok: true, result} | {id, ok: false, error}", () => {
    expect(NativeResponseSchema.safeParse({ id: "1", ok: true, result: {} }).success).toBe(true);
    expect(NativeResponseSchema.safeParse({ id: "1", ok: false, error: "지원하지 않는 기능이에요." }).success).toBe(true);
    expect(NativeResponseSchema.safeParse({ id: "1", ok: false }).success).toBe(false);
  });

  it("NAT-3 앱이 구현하는 메서드 목록(앱 BridgeHandler와 같아야 한다)", () => {
    expect(Object.keys(nativeMethods).sort()).toEqual(
      ["addLink", "getInfo", "getPermissions", "getWatchSettings", "listApps", "requestPermission", "setWatchSettings"].sort(),
    );
  });
});

describe("NAT-3 브리지 클라이언트(src/lib/nativeBridge.ts)", () => {
  it("NAT-3 요청 id로 응답을 짝지어 결과를 zod로 검사해 돌려준다", async () => {
    const port = fakePort((req) => ({ id: req.id, ok: true, result: { media: "granted", usage: false, notifications: true } }));
    const client = createNativeClient(port);
    const [a, b] = await Promise.all([client.call("getPermissions", {}), client.call("getPermissions", {})]);
    expect(a.media).toBe("granted");
    expect(b.usage).toBe(false);
    const ids = port.sent.map((s) => JSON.parse(s).id);
    expect(new Set(ids).size).toBe(2);
  });

  it("NAT-3 ok:false면 앱이 준 문장으로 실패한다", async () => {
    const client = createNativeClient(fakePort((req) => ({ id: req.id, ok: false, error: "지원하지 않는 기능이에요. 앱을 업데이트해 주세요." })));
    await expect(client.call("listApps", {})).rejects.toThrow("앱을 업데이트해 주세요");
  });

  it("NAT-3 결과 모양이 규약과 다르면 실패한다", async () => {
    const client = createNativeClient(fakePort((req) => ({ id: req.id, ok: true, result: { enabled: "yes" } })));
    await expect(client.call("getWatchSettings", {})).rejects.toThrow();
  });

  it("NAT-3 응답이 없으면 시간 초과", async () => {
    vi.useFakeTimers();
    const client = createNativeClient(fakePort(() => undefined), { timeoutMs: 1000 });
    const p = client.call("getInfo", {});
    vi.advanceTimersByTime(1001);
    await expect(p).rejects.toThrow("앱이 응답하지 않아요");
    vi.useRealTimers();
  });
});

describe("NAT-1 앱 안 WebView 판정(UA 꼬리)", () => {
  it("NAT-1 ScrapAndroid/<버전>이 있으면 앱", () => {
    expect(isAndroidAppUserAgent("Mozilla/5.0 (Linux; Android 16; SM-S908N; wv) Chrome/131 Mobile Safari/537.36 ScrapAndroid/0.1.0")).toBe(true);
    expect(isAndroidAppUserAgent("Mozilla/5.0 (Linux; Android 16) Chrome/131 Mobile Safari/537.36")).toBe(false);
    expect(isAndroidAppUserAgent(null)).toBe(false);
  });
});
