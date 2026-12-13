import { NATIVE_UNSUPPORTED } from "@/domain/native";
import type { AddProductResponse } from "@/domain/product";
import { ApiError, addLink as apiAddLink } from "@/lib/clientApi";
import type { NativeClient } from "@/lib/nativeBridge";

/** 기기 읽기(최대 20초) + 서버 분석(최악 2분)을 넉넉히 덮는다 */
export const DEVICE_ADD_TIMEOUT_MS = 180_000;

export interface AddLinkDeps {
  addLink?: (url: string) => Promise<AddProductResponse>;
  /** 앱 안이면 브리지 클라이언트, 브라우저면 null */
  native: NativeClient | null;
  /** 기기에서 읽기 시작할 때(화면 문구를 "상품 페이지를 읽는 중이에요"로) */
  onReadingPage?: () => void;
}

/**
 * 저장함 입력창의 링크 담기. 서버 먼저(PAGE-1). 서버가 needs_page로 답하고 앱 안이면
 * 앱이 기기에서 읽어 담는다(PAGE-6). 브라우저나 addLink를 모르는 옛 앱이면 서버 문장 그대로 실패한다.
 */
export async function addLinkWithDevice(url: string, deps: AddLinkDeps): Promise<AddProductResponse> {
  const add = deps.addLink ?? apiAddLink;
  try {
    return await add(url);
  } catch (e) {
    if (!(e instanceof ApiError) || e.code !== "needs_page" || !deps.native) throw e;
    deps.onReadingPage?.();
    let result;
    try {
      result = await deps.native.call("addLink", { url }, { timeoutMs: DEVICE_ADD_TIMEOUT_MS });
    } catch (bridgeError) {
      if (bridgeError instanceof Error && bridgeError.message === NATIVE_UNSUPPORTED) throw e;
      throw bridgeError;
    }
    if (result.status === "failed") throw new Error(result.message);
    return result.response;
  }
}
