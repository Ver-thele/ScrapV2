"use client";

import {
  NativeResponseSchema,
  nativeMethods,
  type NativeMethod,
  type NativeParams,
  type NativeResult,
} from "@/domain/native";

/**
 * SPEC §14 NAT-3 브리지 클라이언트. 앱이 우리 origin 페이지에만 window.ScrapNative를 넣는다(addWebMessageListener).
 * 요청 {id, method, params}를 보내고 같은 id의 응답을 기다린다. 결과는 규약(zod)으로 검사한다.
 */
export interface NativePort {
  postMessage(data: string): void;
  addEventListener(type: "message", listener: (e: { data: unknown }) => void): void;
}

export interface NativeClient {
  /** timeoutMs: 오래 걸리는 메서드(addLink)만 늘린다 */
  call<M extends NativeMethod>(method: M, params: NativeParams<M>, opts?: { timeoutMs?: number }): Promise<NativeResult<M>>;
}

const TIMEOUT_MESSAGE = "앱이 응답하지 않아요. 앱을 다시 열어 주세요.";

export function createNativeClient(port: NativePort, opts: { timeoutMs?: number } = {}): NativeClient {
  const timeoutMs = opts.timeoutMs ?? 15_000;
  const pending = new Map<string, { resolve: (v: unknown) => void; reject: (e: Error) => void; timer: ReturnType<typeof setTimeout> }>();
  let seq = 0;

  port.addEventListener("message", (e) => {
    let raw: unknown = e.data;
    if (typeof raw === "string") {
      try {
        raw = JSON.parse(raw);
      } catch {
        return;
      }
    }
    const res = NativeResponseSchema.safeParse(raw);
    if (!res.success) return;
    const waiter = pending.get(res.data.id);
    if (!waiter) return;
    pending.delete(res.data.id);
    clearTimeout(waiter.timer);
    if (res.data.ok) waiter.resolve(res.data.result);
    else waiter.reject(new Error(res.data.error));
  });

  return {
    call(method, params, callOpts) {
      const id = `${Date.now().toString(36)}-${++seq}`;
      const spec = nativeMethods[method];
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          pending.delete(id);
          reject(new Error(TIMEOUT_MESSAGE));
        }, callOpts?.timeoutMs ?? timeoutMs);
        pending.set(id, {
          resolve: (v) => {
            const parsed = spec.result.safeParse(v);
            if (parsed.success) resolve(parsed.data as NativeResult<typeof method>);
            else reject(new Error("앱 응답을 이해하지 못했어요. 앱을 업데이트해 주세요."));
          },
          reject,
          timer,
        });
        port.postMessage(JSON.stringify({ id, method, params }));
      });
    },
  };
}

let client: NativeClient | null | undefined;

/** 앱 안이면 클라이언트, 아니면 null(브라우저). */
export function getNativeClient(): NativeClient | null {
  if (client !== undefined) return client;
  const port = typeof window === "undefined" ? undefined : (window as unknown as { ScrapNative?: NativePort }).ScrapNative;
  client = port && typeof port.postMessage === "function" ? createNativeClient(port) : null;
  return client;
}
