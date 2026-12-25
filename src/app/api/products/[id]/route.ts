import { ProductPatchSchema, type ProductResponse } from "@/domain/product";
import { getDeviceId } from "@/server/currentDevice";
import { errorResponse, json } from "@/server/http";
import { getProductService } from "@/server/products";
import { UserInputError } from "@/server/products/service";

export const dynamic = "force-dynamic";
/** SPEC §6: 할인 새로고침은 분석하므로 Vercel Hobby 최대. */
export const maxDuration = 300;

type Ctx = { params: Promise<{ id: string }> };

/** SPEC §9 PATCH /api/products/:id  {status} | {refreshDiscount: true} | {discountEndsOn} | {mustBuy} | {url}(CARD-7) */
export async function PATCH(req: Request, { params }: Ctx) {
  const { id } = await params;
  let analyzing = false;
  try {
    const deviceId = await getDeviceId();
    const parsed = ProductPatchSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) throw new UserInputError("바꿀 내용을 이해하지 못했어요.");
    const service = getProductService();
    const patch = parsed.data;

    let product;
    if ("status" in patch) product = await service.setStatus(deviceId, id, patch.status);
    else if ("refreshDiscount" in patch) {
      analyzing = true;
      product = await service.refreshDiscount(deviceId, id);
    } else if ("mustBuy" in patch) product = await service.setMustBuy(deviceId, id, patch.mustBuy);
    else if ("url" in patch) product = await service.setLink(deviceId, id, patch.url);
    else product = await service.setDiscountEnd(deviceId, id, patch.discountEndsOn);

    const body: ProductResponse = { product };
    return json(body);
  } catch (e) {
    return errorResponse(e, "api/products PATCH", { analyzing });
  }
}

/** SPEC §9 DELETE /api/products/:id → 휴지통으로(deleted_at). */
export async function DELETE(_req: Request, { params }: Ctx) {
  const { id } = await params;
  try {
    const deviceId = await getDeviceId();
    const product = await getProductService().moveToTrash(deviceId, id);
    const body: ProductResponse = { product };
    return json(body);
  } catch (e) {
    return errorResponse(e, "api/products DELETE");
  }
}
