import "server-only";
import { NextResponse } from "next/server";
import { AuthInputError, AuthLimitError } from "@/server/auth/types";
import { NoDeviceError } from "@/server/currentDevice";
import { PageFetchError, UnsupportedSiteError } from "@/server/extractor/pageFetch";
import { ExtractionError, SiteBlockedError } from "@/server/extractor/realExtractor";
import type { ErrorCode } from "@/domain/product";
import { LimitExceededError, NeedsPageError, NotFoundError, UserInputError } from "@/server/products/service";
import { AccountConflictError, RepoError } from "@/server/repo/types";

export const NO_STORE = { "Cache-Control": "no-store" } as const;

export function json(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: NO_STORE });
}

export const GENERIC_ERROR = "잠시 후 다시 시도해 주세요.";
export const ANALYSIS_ERROR = "상품을 분석하지 못했어요. 잠시 후 다시 시도하거나 스크린샷으로 추가해 주세요.";

/**
 * 오류 → 사용자에게 보여 줄 한국어 문장과 HTTP 상태. 우리가 쓴 문장만 그대로 보여 주고,
 * 그 밖의 오류(모델·네트워크·라이브러리)는 내부 메시지를 숨기고 일반 문장으로 바꾼다.
 * 로그에는 오류 이름만 남긴다(메시지에 키·기기 코드가 섞일 수 있다).
 * /share·/api/ingest처럼 상태 코드 대신 문장만 쓰는 곳도 이 함수를 쓴다.
 */
export function describeError(
  e: unknown,
  tag: string,
  opts: { analyzing?: boolean } = {},
): { status: number; message: string; code?: ErrorCode } {
  // SPEC §14 PAGE-1: 앱이 기기에서 읽어 다시 보내라는 신호. 웹은 문장만 보여 준다.
  if (e instanceof NeedsPageError) return { status: 400, message: e.message, code: "needs_page" };
  // 짧은 주소(naver.me 등)는 리다이렉트 끝에서야 EXT-1 쇼핑몰로 판정된다
  if (e instanceof SiteBlockedError || e instanceof UnsupportedSiteError) return { status: 422, message: e.message, code: "needs_page" };
  if (e instanceof UserInputError) return { status: 400, message: e.message };
  // §4.1 계정: 우리가 쓴 문장만 담는다(입력한 이메일·비밀번호는 넣지 않는다)
  if (e instanceof AuthInputError) return { status: 400, message: e.message };
  if (e instanceof AuthLimitError) return { status: 429, message: e.message };
  if (e instanceof AccountConflictError) return { status: 409, message: e.message };
  if (e instanceof NotFoundError) return { status: 404, message: e.message };
  if (e instanceof LimitExceededError) return { status: 429, message: e.message };
  if (e instanceof ExtractionError || e instanceof PageFetchError) {
    // 우리가 쓴 문장이라 키·기기 코드가 섞이지 않는다. 왜 못 담았는지 배포 로그에서 보이게 남긴다.
    console.warn(`[${tag}] 분석 실패: ${e.message}`);
    return { status: 422, message: e.message };
  }
  if (e instanceof NoDeviceError) return { status: 401, message: e.message };
  if (e instanceof RepoError) return { status: 503, message: e.message };
  console.error(`[${tag}] 실패: ${e instanceof Error ? e.name : "unknown"}`);
  return opts.analyzing ? { status: 502, message: ANALYSIS_ERROR } : { status: 500, message: GENERIC_ERROR };
}

/** 오류 → {error: 한국어 문장, code?} (SPEC §9). */
export function errorResponse(e: unknown, tag: string, opts: { analyzing?: boolean } = {}) {
  const { status, message, code } = describeError(e, tag, opts);
  return json(code ? { error: message, code } : { error: message }, status);
}
