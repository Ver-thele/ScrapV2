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

/** SPEC §14 PAGE: 안드로이드 앱이 기기에서 읽은 페이지. url = 사용자가 공유한 주소, finalUrl = 리다이렉트 뒤 주소 */
export interface PageInput {
  url: string;
  finalUrl: string;
  html: string;
}

export interface Extractor {
  extractFromLink(url: string): Promise<ExtractedProduct>;
  /** 이미 받은 HTML로만 분석한다(아무것도 가져오지 않는다) */
  extractFromPage(input: PageInput): Promise<ExtractedProduct>;
  extractFromScreenshot(input: ScreenshotInput): Promise<ExtractedProduct>;
  /** 이미 저장된 링크의 최신 할인 정보만 가져오기 */
  fetchDiscount(url: string): Promise<ExtractedProduct["discount"]>;
}
