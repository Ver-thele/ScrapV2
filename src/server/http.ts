import "server-only";
import { NextResponse } from "next/server";
import { NoDeviceError } from "@/server/currentDevice";
import { PageFetchError } from "@/server/extractor/pageFetch";
import { ExtractionError } from "@/server/extractor/realExtractor";
import { LimitExceededError, NotFoundError, UserInputError } from "@/server/products/service";
import { RepoError } from "@/server/repo/types";

export const NO_STORE = { "Cache-Control": "no-store" } as const;

export function json(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: NO_STORE });
}

export const GENERIC_ERROR = "잠시 후 다시 시도해 주세요.";
export const ANALYSIS_ERROR = "상품을 분석하지 못했어요. 잠시 후 다시 시도하거나 스크린샷으로 추가해 주세요.";

/**
 * 오류 → {error: 한국어 문장}. 우리가 쓴 문장만 그대로 보여 주고,
 * 그 밖의 오류(모델·네트워크·라이브러리)는 내부 메시지를 숨기고 일반 문장으로 바꾼다.
 * 로그에는 오류 이름만 남긴다(메시지에 키·기기 코드가 섞일 수 있다).
 */
export function errorResponse(e: unknown, tag: string, opts: { analyzing?: boolean } = {}) {
  if (e instanceof UserInputError) return json({ error: e.message }, 400);
  if (e instanceof NotFoundError) return json({ error: e.message }, 404);
  if (e instanceof LimitExceededError) return json({ error: e.message }, 429);
  if (e instanceof ExtractionError || e instanceof PageFetchError) return json({ error: e.message }, 422);
  if (e instanceof NoDeviceError) return json({ error: e.message }, 401);
  if (e instanceof RepoError) return json({ error: e.message }, 503);
  console.error(`[${tag}] 실패: ${e instanceof Error ? e.name : "unknown"}`);
  return json({ error: opts.analyzing ? ANALYSIS_ERROR : GENERIC_ERROR }, opts.analyzing ? 502 : 500);
}
