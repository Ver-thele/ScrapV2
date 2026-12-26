import type { DeviceCode } from "@/domain/device";
import { describeError } from "@/server/http";
import { getProductService } from "@/server/products";
import { NO_LINK_MESSAGE, pickSharedUrl } from "./pickSharedUrl";

/** 공유 결과를 싣고 돌아가는 화면(SPEC §7.2). 저장함이 쿼리를 읽어 토스트로 보여 준다. */
export const SHARED_PARAM = "shared";
export const SHARE_ERROR_PARAM = "shareError";
const SAVED = "/saved";

export const sharedTarget = (main: string) => `${SAVED}?${SHARED_PARAM}=${encodeURIComponent(main)}`;
export const shareErrorTarget = (message: string) => `${SAVED}?${SHARE_ERROR_PARAM}=${encodeURIComponent(message)}`;

/**
 * 휴대폰 공유하기로 받은 폼(title, text, url, file)으로 상품을 담고,
 * 결과를 실어 돌아갈 저장함 주소(/saved?shared=… 또는 /saved?shareError=…)를 돌려준다. 예외를 던지지 않는다.
 */
export async function resolveShare(deviceId: DeviceCode, form: FormData): Promise<string> {
  try {
    const service = getProductService({ channel: "share" });
    const file = form.get("file");
    let main: string;
    if (file instanceof File && file.size > 0) {
      const data = new Uint8Array(await file.arrayBuffer());
      main = (await service.addFromScreenshot(deviceId, { filename: file.name, mimeType: file.type, data })).product.category.main;
    } else {
      const str = (k: string) => {
        const v = form.get(k);
        return typeof v === "string" ? v : null;
      };
      const url = pickSharedUrl({ url: str("url"), text: str("text"), title: str("title") });
      if (!url) return shareErrorTarget(NO_LINK_MESSAGE);
      main = (await service.addFromLink(deviceId, url)).product.category.main;
    }
    return sharedTarget(main);
  } catch (e) {
    return shareErrorTarget(describeError(e, "share", { analyzing: true }).message);
  }
}
