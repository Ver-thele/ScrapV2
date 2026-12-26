import { NO_LINK_MESSAGE, pickSharedUrl } from "@/app/share/pickSharedUrl";
import { DeviceCodeSchema } from "@/domain/device";
import { APP_NAME } from "@/lib/brand";
import { describeError, json } from "@/server/http";
import { getProductService } from "@/server/products";
import { UserInputError } from "@/server/products/service";
import { getRepo } from "@/server/repo";

export const dynamic = "force-dynamic";
/** SPEC §6: 분석하는 라우트는 Vercel Hobby 최대. */
export const maxDuration = 300;

const WRONG_CODE_MESSAGE = `기기 코드가 맞지 않아요. ${APP_NAME} 설정 화면에서 코드를 다시 복사해 주세요.`;

/** 단축어가 알림으로 보여 줄 수 있게 항상 HTTP 200. 형식은 One-way door(SPEC §2): {ok, name, category} | {ok: false, error}. */
const fail = (error: string) => json({ ok: false, error });

/**
 * SPEC §7.3 아이폰 단축어. 쿠키가 없어서 헤더 x-scrap-code의 기기 코드로 기기를 찾는다.
 * 코드는 쿼리스트링으로 받지 않는다(로그에 남는다). 없는 코드로 기기를 새로 만들지도 않는다.
 * 본문: JSON {url} 또는 multipart file.
 */
export async function POST(req: Request) {
  try {
    const code = DeviceCodeSchema.safeParse(req.headers.get("x-scrap-code")?.trim());
    if (!code.success) return fail(WRONG_CODE_MESSAGE);
    const repo = getRepo();
    if (!(await repo.devices.exists(code.data))) return fail(WRONG_CODE_MESSAGE);
    // §4.1 로그인하면서 계정 저장함으로 합쳐진 기기의 코드면, 단축어를 다시 설정하지 않아도 계정 저장함에 담는다
    const deviceId = (await repo.devices.mergedInto(code.data)) ?? code.data;
    await repo.devices.ensure(deviceId); // last_seen_at 갱신(하루 한 번)

    const service = getProductService({ channel: "ios" });
    const type = req.headers.get("content-type") ?? "";
    let result;
    if (type.includes("multipart/form-data")) {
      const file = await req
        .formData()
        .then((fd) => fd.get("file"))
        .catch(() => null);
      if (!(file instanceof File) || file.size === 0) throw new UserInputError("올릴 이미지를 골라 주세요.");
      const data = new Uint8Array(await file.arrayBuffer());
      result = await service.addFromScreenshot(deviceId, { filename: file.name, mimeType: file.type, data });
    } else {
      const raw: unknown = await req.json().catch(() => null);
      const rawUrl = raw && typeof raw === "object" && "url" in raw && typeof raw.url === "string" ? raw.url : null;
      // 공유 시트가 "상품명 https://…"처럼 글과 함께 줘도 주소만 골라낸다
      const url = pickSharedUrl({ url: rawUrl });
      if (!url) throw new UserInputError(NO_LINK_MESSAGE);
      result = await service.addFromLink(deviceId, url);
    }
    return json({ ok: true, name: result.product.name, category: result.product.category.main });
  } catch (e) {
    return fail(describeError(e, "api/ingest", { analyzing: true }).message);
  }
}
