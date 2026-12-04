/**
 * 화면에서 부르는 API(SPEC §9). 응답은 도메인 zod 스키마로 확인한다.
 * 실패하면 서버가 준 한국어 문장을 담은 Error를 던진다.
 */
import {
  AddProductResponseSchema,
  OkResponseSchema,
  TrashEmptiedResponseSchema,
  ProductListResponseSchema,
  ProductResponseSchema,
  type AddProductResponse,
  type Product,
  type ProductPatch,
} from "@/domain/product";

const FALLBACK = "요청에 실패했어요. 잠시 후 다시 시도해 주세요.";

async function request<T>(input: string, init: RequestInit, parse: (v: unknown) => T): Promise<T> {
  let res: Response;
  try {
    res = await fetch(input, { cache: "no-store", ...init });
  } catch {
    throw new Error("인터넷 연결을 확인해 주세요.");
  }
  const body: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    if (res.status === 413) throw new Error("이미지가 너무 커요. 더 작은 이미지로 시도해 주세요.");
    const msg = body && typeof body === "object" && "error" in body && typeof body.error === "string" ? body.error : FALLBACK;
    throw new Error(msg);
  }
  return parse(body);
}

export function fetchProducts(): Promise<Product[]> {
  return request("/api/products", {}, (v) => ProductListResponseSchema.parse(v).products);
}

export function addLink(url: string): Promise<AddProductResponse> {
  return request(
    "/api/products",
    { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ url }) },
    (v) => AddProductResponseSchema.parse(v),
  );
}

export function addScreenshot(file: File): Promise<AddProductResponse> {
  const fd = new FormData();
  fd.append("file", file);
  return request("/api/products", { method: "POST", body: fd }, (v) => AddProductResponseSchema.parse(v));
}

export function patchProduct(id: string, patch: ProductPatch): Promise<Product> {
  return request(
    `/api/products/${encodeURIComponent(id)}`,
    { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify(patch) },
    (v) => ProductResponseSchema.parse(v).product,
  );
}

export function deleteProduct(id: string): Promise<Product> {
  return request(`/api/products/${encodeURIComponent(id)}`, { method: "DELETE" }, (v) => ProductResponseSchema.parse(v).product);
}

/** MB-1: 켜기·끄기. 메모는 켤 때만(끄면 서버가 지운다). */
export function setMustBuy(id: string, mustBuy: boolean, note?: string | null): Promise<Product> {
  return patchProduct(id, mustBuy ? { mustBuy, mustBuyNote: note ?? null } : { mustBuy });
}

/** TR-1 되돌리기 · TR-3 복원. */
export function restoreProduct(id: string): Promise<Product> {
  return request(
    `/api/trash/${encodeURIComponent(id)}/restore`,
    { method: "POST" },
    (v) => ProductResponseSchema.parse(v).product,
  );
}

/** TR-3 영구 삭제. */
export function deleteForever(id: string): Promise<void> {
  return request(`/api/trash/${encodeURIComponent(id)}`, { method: "DELETE" }, (v) => void OkResponseSchema.parse(v));
}

/** TR-3 휴지통 비우기. 지운 개수. */
export function emptyTrash(): Promise<number> {
  return request("/api/trash", { method: "DELETE" }, (v) => TrashEmptiedResponseSchema.parse(v).removed);
}
