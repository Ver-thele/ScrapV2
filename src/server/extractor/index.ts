import type { Extractor } from "./types";
import { createClaudeLlm } from "./llm";
import { createMockExtractor } from "./mockExtractor";
import { createRealExtractor } from "./realExtractor";

export type ExtractorMode = "real" | "mock";

/**
 * 어떤 분석기를 쓸지 정한다.
 *  - ANTHROPIC_API_KEY 가 있으면 실제 분석기(Claude)
 *  - 없거나 EXTRACTOR=mock 이면 mock (B 담당자가 키 없이도 개발 가능)
 */
export function pickExtractor(
  env: Record<string, string | undefined> = process.env,
  saveImage?: (webp: Uint8Array) => Promise<string>,
): { extractor: Extractor; mode: ExtractorMode } {
  const wantMock = env.EXTRACTOR === "mock";
  const key = env.ANTHROPIC_API_KEY?.trim();
  if (!wantMock && key) return { extractor: createRealExtractor({ llm: createClaudeLlm(key), saveImage }), mode: "real" };
  return { extractor: createMockExtractor(undefined, saveImage), mode: "mock" };
}
