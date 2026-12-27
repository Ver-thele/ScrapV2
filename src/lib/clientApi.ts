/**
 * 화면에서 부르는 API(SPEC §9). 응답은 도메인 zod 스키마로 확인한다.
 * 실패하면 서버가 준 한국어 문장을 담은 Error를 던진다.
 */
import { SignedInResponseSchema, type SignedInResponse } from "@/domain/auth";
import {
  AlertsResponseSchema,
  TriggerResponseSchema,
  type AlertsResponse,
  type Trigger,
} from "@/domain/alert";
import {
  EmailAlertsResponseSchema,
  EmailClickResponseSchema,
  EmailOffResponseSchema,
  type EmailAlertsResponse,
  type EmailClickResponse,
} from "@/domain/emailAlert";
import {
  AddProductResponseSchema,
  ErrorCodeSchema,
  OkResponseSchema,
  TrashEmptiedResponseSchema,
  ProductListResponseSchema,
  ProductResponseSchema,
  type AddProductResponse,
  type ErrorCode,
  type Product,
  type ProductPatch,
} from "@/domain/product";

const FALLBACK = "요청에 실패했어요. 잠시 후 다시 시도해 주세요.";

/** 서버가 준 한국어 문장과, 있으면 code(SPEC §9, 예: needs_page). */
export class ApiError extends Error {
  constructor(
    message: string,
    readonly code?: ErrorCode,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

/**
 * NOTI-3: 상품·알림·일정을 바꾸는 요청이 성공하면 이 이벤트를 띄운다. 배지(AlertsProvider)가 듣고 다시 센다.
 * 화면마다 따로 알리지 않아도 상품 카드·알림·정리 카드의 모든 변경이 배지에 반영된다.
 */
export const DATA_CHANGED_EVENT = "scrap:changed";

function notifyChanged(): void {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(DATA_CHANGED_EVENT));
}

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
    const code = body && typeof body === "object" && "code" in body ? ErrorCodeSchema.safeParse(body.code).data : undefined;
    throw new ApiError(msg, code);
  }
  const value = parse(body);
  if ((init.method ?? "GET").toUpperCase() !== "GET") notifyChanged();
  return value;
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

/** MB-1: 켜기·끄기. */
export function setMustBuy(id: string, mustBuy: boolean): Promise<Product> {
  return patchProduct(id, { mustBuy });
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

// ─────────────────────────────────────────────────────────────
// S3 알림·일정·정리 카드
// ─────────────────────────────────────────────────────────────

/** NOTI-2: 알림 화면과 배지를 한 번에. */
export function fetchAlerts(): Promise<AlertsResponse> {
  return request("/api/alerts", {}, (v) => AlertsResponseSchema.parse(v));
}

/** MB-4 [확인]. */
export function dismissAlert(key: string): Promise<void> {
  return request(
    "/api/alerts/dismiss",
    { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ key }) },
    (v) => void OkResponseSchema.parse(v),
  );
}

/** SCH-1: date는 날짜 선택칸 값(선택). */
export function addTrigger(text: string, date?: string): Promise<Trigger> {
  return request(
    "/api/triggers",
    { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text, date }) },
    (v) => TriggerResponseSchema.parse(v).trigger,
  );
}

/** SCH-4 확인·다시 보기. */
export function setTriggerDismissed(id: string, dismissed: boolean): Promise<Trigger> {
  return request(
    `/api/triggers/${encodeURIComponent(id)}`,
    { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ dismissed }) },
    (v) => TriggerResponseSchema.parse(v).trigger,
  );
}

/** SCH-5 일정 날짜 고치기. */
export function setTriggerDate(id: string, date: string): Promise<Trigger> {
  return request(
    `/api/triggers/${encodeURIComponent(id)}`,
    { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ date }) },
    (v) => TriggerResponseSchema.parse(v).trigger,
  );
}

/** SCH-4 일정 지우기. */
export function deleteTrigger(id: string): Promise<void> {
  return request(`/api/triggers/${encodeURIComponent(id)}`, { method: "DELETE" }, (v) => void OkResponseSchema.parse(v));
}

/** CLN-1 정리 카드. */
export function fetchCards(): Promise<Product[]> {
  return request("/api/cards", {}, (v) => ProductListResponseSchema.parse(v).products);
}

// ─────────────────────────────────────────────────────────────
// §4.1 이메일 계정(선택)
// ─────────────────────────────────────────────────────────────

const postJson = (body: unknown): RequestInit => ({
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify(body),
});

/** 가입하고 바로 로그인한다(확인 메일 없음). 성공하면 sid 쿠키가 계정 저장함으로 바뀐다. */
export function signUp(email: string, password: string): Promise<SignedInResponse> {
  return request("/api/auth/signup", postJson({ email, password }), (v) => SignedInResponseSchema.parse(v));
}

/** 로그인. 성공하면 sid 쿠키가 계정 저장함으로 바뀐다. 이 기기에서 합친 상품 수를 돌려준다. */
export function logIn(email: string, password: string): Promise<SignedInResponse> {
  return request("/api/auth/login", postJson({ email, password }), (v) => SignedInResponseSchema.parse(v));
}

/** 비밀번호 재설정 메일을 보낸다. */
export function requestPasswordReset(email: string): Promise<void> {
  return request("/api/auth/forgot", postJson({ email }), (v) => void OkResponseSchema.parse(v));
}

/** 재설정 메일의 링크에서 새 비밀번호로 바꾸고 로그인한다. */
export function resetPassword(tokenHash: string, password: string): Promise<SignedInResponse> {
  return request("/api/auth/reset", postJson({ tokenHash, password }), (v) => SignedInResponseSchema.parse(v));
}

/** 로그아웃: 이 브라우저는 빈 새 저장함을 쓴다. */
export function logOut(): Promise<void> {
  return request("/api/auth/logout", { method: "POST" }, (v) => void OkResponseSchema.parse(v));
}

// ─────────────────────────────────────────────────────────────
// §8.13 이메일 알림
// ─────────────────────────────────────────────────────────────

/** MAIL-1 설정의 이메일 알림 스위치. */
export function setEmailAlerts(enabled: boolean): Promise<EmailAlertsResponse> {
  return request("/api/email/alerts", postJson({ enabled }), (v) => EmailAlertsResponseSchema.parse(v));
}

/** MAIL-7 메일의 [살지 정하기]로 들어왔을 때. */
export function openFromEmail(id: string): Promise<EmailClickResponse> {
  return request("/api/email/click", postJson({ id }), (v) => EmailClickResponseSchema.parse(v));
}

/** MAIL-8 메일의 끄기 링크. */
export async function turnOffEmailAlerts(token: string): Promise<void> {
  await request("/api/email/off", postJson({ token }), (v) => EmailOffResponseSchema.parse(v));
}
