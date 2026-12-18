import type { Extractor, PageInput, ScreenshotInput } from "./types";
import type { ExtractedProduct } from "@/domain/product";
import { classify } from "./classifier";
import { makeThumbnail } from "./thumbnail";

/**
 * 실제 분석 없이 입력(URL/파일명)을 해시해 결정론적인 샘플 상품을 돌려주는 가짜 추출기.
 * 실제 추출기로 교체할 때는 Extractor 인터페이스(contracts/a-interface.ts)만 지키면 됩니다.
 */
const CATALOG: Array<{ name: string; brand: string; price: number; original: number | null; season: ExtractedProduct["attributes"]["season"]; formality: "casual" | "smart_casual" | "formal" | null; color: string | null }> = [
  { name: "헤링본 울 니트", brand: "목업브랜드", price: 69000, original: 99000, season: ["fall", "winter"], formality: "casual", color: "그레이" },
  { name: "스트레이트 슬랙스", brand: "목업브랜드", price: 52000, original: null, season: ["spring", "fall"], formality: "smart_casual", color: "블랙" },
  { name: "미니멀 레더 로퍼", brand: "목업브랜드", price: 169000, original: 210000, season: ["spring", "fall"], formality: "formal", color: "브라운" },
  { name: "후드 집업 자켓", brand: "목업브랜드", price: 84000, original: 110000, season: ["spring", "fall"], formality: "casual", color: "네이비" },
  { name: "코튼 반팔 티셔츠", brand: "목업브랜드", price: 19900, original: null, season: ["summer"], formality: "casual", color: "화이트" },
  { name: "숏 다운 패딩", brand: "목업브랜드", price: 199000, original: 289000, season: ["winter"], formality: "casual", color: "블랙" },
  // EXT-2 쇼핑 전반: 옷이 아니면 계절·격식·색은 비운다
  { name: "수분 크림 50ml", brand: "목업뷰티", price: 28000, original: 35000, season: [], formality: null, color: null },
  { name: "노이즈캔슬링 무선 이어폰", brand: "목업전자", price: 189000, original: 229000, season: [], formality: null, color: null },
  { name: "원터치 캠핑 텐트", brand: "목업아웃도어", price: 129000, original: null, season: [], formality: null, color: null },
];

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function sourceOf(url: string): ExtractedProduct["source"] {
  const u = url.toLowerCase();
  if (u.includes("musinsa")) return "musinsa";
  if (u.includes("29cm")) return "29cm";
  if (u.includes("wconcept")) return "wconcept";
  return "other";
}

const DAY = 86_400_000;

/** 같은 입력이면 같은 할인 결과(종료일은 호출 시점 기준 1~9일 뒤 또는 없음) */
function discountFor(key: string, price: number, original: number | null, now: Date) {
  const h = hash(key + "discount");
  const onSale = original !== null;
  const endsInDays = h % 4 === 0 ? null : (h % 9) + 1;
  return {
    isOnSale: onSale,
    salePrice: onSale ? price : null,
    endsAt: onSale && endsInDays !== null ? new Date(now.getTime() + endsInDays * DAY).toISOString() : null,
    fetchedAt: now.toISOString(),
  };
}

export function createMockExtractor(now: () => Date = () => new Date(), saveImage?: (webp: Uint8Array) => Promise<string>): Extractor {
  const build = (key: string, source: ExtractedProduct["source"], url: string | null): ExtractedProduct => {
    const item = CATALOG[hash(key) % CATALOG.length]!;
    return {
      source,
      url,
      name: item.name,
      brand: item.brand,
      imageUrl: null,
      price: item.price,
      originalPrice: item.original,
      currency: "KRW",
      category: classify(item.name),
      attributes: { season: item.season, color: item.color, formality: item.formality, style_tags: [] },
      discount: discountFor(key, item.price, item.original, now()),
      imagePath: null,
    };
  };

  return {
    async extractFromLink(url: string) {
      new URL(url); // 잘못된 URL이면 예외
      return build(url, sourceOf(url), url);
    },
    /** SPEC §14 PAGE: 링크와 같은 결과(같은 링크면 같은 상품). 받은 HTML은 보지 않는다. */
    async extractFromPage({ url }: PageInput) {
      new URL(url);
      return build(url, sourceOf(url), url);
    },
    async extractFromScreenshot(input: ScreenshotInput) {
      const product = build(input.filename + input.data.length, "screenshot", null);
      // mock은 사진 영역을 인식하지 못하므로 스크린샷 전체를 썸네일로 쓴다(저장 경로 확인용)
      const thumb = saveImage ? await makeThumbnail(input.data, null) : null;
      if (thumb && saveImage) product.imagePath = await saveImage(thumb);
      return product;
    },
    async fetchDiscount(url: string) {
      const item = CATALOG[hash(url) % CATALOG.length]!;
      return discountFor(url, item.price, item.original, now());
    },
  };
}
