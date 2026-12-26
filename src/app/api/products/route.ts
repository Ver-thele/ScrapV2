import { AddLinkRequestSchema, FolderSchema, type AddProductResponse, type ProductListResponse } from "@/domain/product";
import { isAndroidAppUserAgent } from "@/lib/nativeApp";
import { sortForFolder } from "@/lib/productView";
import { getDeviceId } from "@/server/currentDevice";
import { errorResponse, json } from "@/server/http";
import { getProductService } from "@/server/products";
import { UserInputError } from "@/server/products/service";

export const dynamic = "force-dynamic";
/** SPEC §6: 분석하는 라우트는 Vercel Hobby 최대. */
export const maxDuration = 300;

/** SPEC §9 GET /api/products?folder=<대분류 | mustbuy | all>&sub=<소분류> */
export async function GET(req: Request) {
  try {
    const deviceId = await getDeviceId();
    const sp = new URL(req.url).searchParams;
    const folderParam = sp.get("folder");
    const folder = folderParam === null ? null : FolderSchema.safeParse(folderParam);
    if (folder && !folder.success) throw new UserInputError("없는 폴더예요.");
    const sub = sp.get("sub");

    let products = await getProductService().list(deviceId);
    if (folder?.success) {
      products =
        folder.data === "all"
          ? products
          : folder.data === "mustbuy"
            ? products.filter((p) => p.mustBuy && p.status === "saved")
            : products.filter((p) => p.category.main === folder.data);
      products = sortForFolder(products);
    }
    if (sub) products = products.filter((p) => p.category.sub === sub);

    const body: ProductListResponse = { products };
    return json(body);
  } catch (e) {
    return errorResponse(e, "api/products GET");
  }
}

/** SPEC §9 POST /api/products  JSON {url, page?} | multipart file → 201 {product, notice?}. page는 안드로이드 앱(SPEC §14). */
export async function POST(req: Request) {
  try {
    const deviceId = await getDeviceId();
    // LOG-4: 안드로이드 앱(WebView·네이티브)은 UA 꼬리 ScrapAndroid로 구분한다
    const service = getProductService({ channel: isAndroidAppUserAgent(req.headers.get("user-agent")) ? "app" : "web" });
    const type = req.headers.get("content-type") ?? "";

    let body: AddProductResponse;
    if (type.includes("multipart/form-data")) {
      const file = await req
        .formData()
        .then((fd) => fd.get("file"))
        .catch(() => null);
      if (!(file instanceof File) || file.size === 0) throw new UserInputError("올릴 이미지를 골라 주세요.");
      const data = new Uint8Array(await file.arrayBuffer());
      body = await service.addFromScreenshot(deviceId, { filename: file.name, mimeType: file.type, data });
    } else {
      const raw = await req.json().catch(() => null);
      const parsed = AddLinkRequestSchema.safeParse(raw);
      if (!parsed.success) throw new UserInputError("상품 링크나 스크린샷을 넣어 주세요.");
      body = await service.addFromLink(deviceId, parsed.data.url, parsed.data.page);
    }
    return json(body, 201);
  } catch (e) {
    return errorResponse(e, "api/products POST", { analyzing: true });
  }
}
