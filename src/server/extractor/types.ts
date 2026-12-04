/**
 * 분석기 인터페이스(이전 contracts/a-interface.ts의 Extractor 부분).
 * 바꾸는 곳은 src/server/extractor/ 한 곳뿐이다.
 */
import type { ExtractedProduct } from "@/domain/product";

export interface ScreenshotInput {
  filename: string;
  mimeType: string;
  data: Uint8Array;
}

export interface Extractor {
  extractFromLink(url: string): Promise<ExtractedProduct>;
  extractFromScreenshot(input: ScreenshotInput): Promise<ExtractedProduct>;
  /** 이미 저장된 링크의 최신 할인 정보만 가져오기 */
  fetchDiscount(url: string): Promise<ExtractedProduct["discount"]>;
}
