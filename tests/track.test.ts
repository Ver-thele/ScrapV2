import { afterEach, describe, expect, it, vi } from "vitest";
import { track } from "@/lib/track";

/** SPEC §8.12 LOG-5·6·7: 클라이언트 이벤트 보내기. 페이지를 떠나도 가도록 sendBeacon을 먼저 쓰고, 실패를 화면에 알리지 않는다. */

const PRODUCT_ID = "7b0c1c1e-3f0a-4d55-9a51-0d1f0a6f2b11";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("§8.12 track()", () => {
  it("LOG-5 sendBeacon으로 /api/events에 JSON을 보낸다", async () => {
    const beacon = vi.fn((_url: string, _data: Blob) => true);
    vi.stubGlobal("navigator", { sendBeacon: beacon });
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);

    track({ name: "shop_opened", props: { from: "photo", productId: PRODUCT_ID } });

    expect(beacon).toHaveBeenCalledTimes(1);
    const [url, blob] = beacon.mock.calls[0]!;
    expect(url).toBe("/api/events");
    expect(blob.type).toBe("application/json");
    expect(JSON.parse(await blob.text())).toEqual({ name: "shop_opened", props: { from: "photo", productId: PRODUCT_ID } });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("LOG-7 sendBeacon이 없거나 거절하면 fetch keepalive로 보낸다", () => {
    vi.stubGlobal("navigator", { sendBeacon: () => false });
    const fetchSpy = vi.fn(async () => new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetchSpy);

    track({ name: "card_action", props: { action: "delete", view: "saved", productId: PRODUCT_ID } });

    expect(fetchSpy).toHaveBeenCalledWith(
      "/api/events",
      expect.objectContaining({ method: "POST", keepalive: true, body: JSON.stringify({ name: "card_action", props: { action: "delete", view: "saved", productId: PRODUCT_ID } }) }),
    );
  });

  it("LOG-7 보내기에 실패해도 던지지 않는다", () => {
    vi.stubGlobal("navigator", {
      sendBeacon: () => {
        throw new Error("blocked");
      },
    });
    vi.stubGlobal("fetch", () => Promise.reject(new Error("offline")));
    expect(() => track({ name: "card_action", props: { action: "menu", view: "saved", productId: PRODUCT_ID } })).not.toThrow();
  });
});
