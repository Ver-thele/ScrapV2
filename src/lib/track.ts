import type { TrackedEvent } from "@/domain/event";

const ENDPOINT = "/api/events";

/**
 * SPEC §8.12 LOG-5·6: 클라이언트 사용 지표를 보낸다. 판매 페이지로 떠나는 순간에도 가도록 sendBeacon을 먼저 쓰고,
 * 안 되면 fetch keepalive로 보낸다. 실패는 화면에 알리지 않는다(LOG-7).
 */
export function track(event: TrackedEvent): void {
  const body = JSON.stringify(event);
  try {
    if (typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function") {
      if (navigator.sendBeacon(ENDPOINT, new Blob([body], { type: "application/json" }))) return;
    }
  } catch {
    // 아래 fetch로 한 번 더 시도한다
  }
  try {
    void fetch(ENDPOINT, { method: "POST", headers: { "content-type": "application/json" }, body, keepalive: true }).catch(
      () => undefined,
    );
  } catch {
    // 보내지 못해도 화면은 그대로 둔다
  }
}
