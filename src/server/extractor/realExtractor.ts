import type { Extractor, PageInput, ScreenshotInput } from "./types";
import {
  CategorySchema,
  ExtractedProductSchema,
  FORMALITY,
  SEASONS,
  type ExtractedProduct,
} from "@/domain/product";
import { classify } from "./classifier";
import { buildContext, jsonLdImage, jsonLdPrice, parsePage } from "./htmlParse";
import { IMAGE_TYPES, MAX_IMAGE_BYTES, type LlmProduct, type ProductLlm } from "./llm";
import { makeThumbnail, normalizeBox } from "./thumbnail";
import { BlockedBySiteError, fetchPage, type PageFetcher } from "./pageFetch";

export class ExtractionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ExtractionError";
  }
}

/**
 * 사이트가 우리 서버를 막았고 웹 페치로도 못 읽었다. 문장은 웹과 같은 "스크린샷으로 추가해 주세요"이고,
 * 안드로이드 앱에는 code needs_page로 "기기에서 읽어 다시 보내기" 신호가 된다(SPEC §14).
 */
export class SiteBlockedError extends ExtractionError {
  constructor(message: string) {
    super(message);
    this.name = "SiteBlockedError";
  }
}

export interface RealExtractorDeps {
  llm: ProductLlm;
  fetchPage?: PageFetcher;
  /** 스크린샷에서 잘라낸 썸네일(WEBP)을 저장하고 Storage 경로를 돌려준다. 없으면 썸네일을 만들지 않는다 */
  saveImage?: (webp: Uint8Array) => Promise<string>;
  now?: () => Date;
}

function sourceOf(url: string): ExtractedProduct["source"] {
  const h = new URL(url).hostname.toLowerCase();
  if (h.endsWith("musinsa.com")) return "musinsa";
  if (h.endsWith("29cm.co.kr")) return "29cm";
  if (h === "wconcept.co.kr" || h.endsWith(".wconcept.co.kr")) return "wconcept";
  return "other";
}

/** 한국 시간 기준 그날 끝(23:59:59)을 UTC ISO로. 이미 지났거나 형식이 틀리면 null */
function endOfDayKst(ymd: string | null, now: Date): string | null {
  if (!ymd || !/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return null;
  const d = new Date(`${ymd}T23:59:59+09:00`);
  if (Number.isNaN(d.getTime()) || d.getTime() < now.getTime()) return null;
  return d.toISOString();
}

const todayKst = (now: Date) => new Date(now.getTime() + 9 * 3_600_000).toISOString().slice(0, 10);
const asInt = (n: number | null | undefined) => (typeof n === "number" && Number.isFinite(n) && n > 0 ? Math.round(n) : null);
const absUrl = (u: string | null, base: string | null) => {
  if (!u) return null;
  try {
    return new URL(u, base ?? undefined).toString();
  } catch {
    return null;
  }
};

/** LLM 결과를 계약(ExtractedProduct)에 맞춰 검증·정리한다 */
function toExtracted(
  r: LlmProduct,
  ctx: { source: ExtractedProduct["source"]; url: string | null; knownPrice: number | null; fallbackImage: string | null; now: Date },
): ExtractedProduct {
  if (!r.isProductPage || !r.name) {
    throw new ExtractionError("상품 정보를 찾지 못했어요. 상품 상세 페이지 링크인지 확인하거나 스크린샷으로 추가해 보세요.");
  }
  // 페이지에 구조화된 가격(JSON-LD)이 있으면 모델 값보다 우선
  const price = ctx.knownPrice ?? asInt(r.price);
  if (!price) throw new ExtractionError("가격을 읽지 못했어요. 가격이 보이는 화면으로 다시 시도해 주세요.");
  const original = asInt(r.originalPrice);
  const onSale = original !== null && original > price;

  const cat = CategorySchema.safeParse({ main: r.mainCategory, sub: r.subCategory });
  const season = r.seasons.filter((s): s is (typeof SEASONS)[number] => (SEASONS as readonly string[]).includes(s));
  const formality = (FORMALITY as readonly string[]).includes(r.formality ?? "") ? (r.formality as (typeof FORMALITY)[number]) : null;

  return ExtractedProductSchema.parse({
    source: ctx.source,
    url: ctx.url,
    name: r.name.trim(),
    brand: r.brand?.trim() || null,
    imageUrl: absUrl(r.imageUrl, ctx.url) ?? ctx.fallbackImage,
    price,
    originalPrice: onSale ? original : null,
    currency: "KRW",
    // 모델의 분류가 분류표에 없으면 규칙 분류기로 대체
    category: cat.success ? cat.data : classify(r.name),
    attributes: { season, color: r.color?.trim() || null, formality, style_tags: r.styleTags.slice(0, 4) },
    discount: {
      isOnSale: onSale,
      salePrice: onSale ? price : null,
      endsAt: onSale ? endOfDayKst(r.discountEndsOn, ctx.now) : null,
      fetchedAt: ctx.now.toISOString(),
    },
  });
}

export function createRealExtractor(deps: RealExtractorDeps): Extractor {
  const fetcher = deps.fetchPage ?? fetchPage;
  const now = deps.now ?? (() => new Date());

  const BLOCKED_HELP = "이 쇼핑몰은 자동 불러오기를 허용하지 않아요. 상품 화면을 스크린샷으로 추가해 주세요.";

  /** 사이트가 우리 서버의 접근을 막았을 때: Anthropic 웹 페치 도구로 한 번 더 시도 */
  async function viaWebFetch(url: string): Promise<ExtractedProduct> {
    const t = now();
    let llm: LlmProduct;
    try {
      llm = await deps.llm.extractFromUrl!({ url, today: todayKst(t) });
    } catch {
      throw new SiteBlockedError(BLOCKED_HELP);
    }
    try {
      return toExtracted(llm, { source: sourceOf(url), url, knownPrice: null, fallbackImage: null, now: t });
    } catch (e) {
      // 페이지를 못 읽어서 상품 정보가 비어 있는 경우도 "막힘" 안내로 통일
      if (e instanceof ExtractionError && !llm.isProductPage) throw new SiteBlockedError(BLOCKED_HELP);
      throw e;
    }
  }

  async function fromLink(url: string): Promise<ExtractedProduct> {
    let fetched: { finalUrl: string; html: string };
    try {
      fetched = await fetcher(url);
    } catch (e) {
      if (e instanceof BlockedBySiteError) {
        if (deps.llm.extractFromUrl) return viaWebFetch(url);
        throw new SiteBlockedError(BLOCKED_HELP);
      }
      throw e;
    }
    return fromHtml(url, fetched.finalUrl, fetched.html);
  }

  /** 받은 HTML로 분석한다. 서버가 가져온 페이지와 앱이 기기에서 읽은 페이지(PAGE)가 같은 길을 쓴다. */
  async function fromHtml(url: string, finalUrl: string, html: string): Promise<ExtractedProduct> {
    const page = parsePage(html);
    if (!page.jsonLdProduct && !page.og["og:title"] && !page.embeddedJson && page.text.length < 200) {
      throw new ExtractionError("페이지에서 상품 정보를 읽지 못했어요(로그인이 필요하거나 앱 전용 페이지일 수 있어요). 스크린샷으로 추가해 보세요.");
    }
    const t = now();
    const llm = await deps.llm.extract({ text: buildContext(page, finalUrl), today: todayKst(t) });
    return toExtracted(llm, {
      source: sourceOf(finalUrl),
      url,
      knownPrice: jsonLdPrice(page.jsonLdProduct),
      fallbackImage: absUrl(page.og["og:image"] ?? jsonLdImage(page.jsonLdProduct), finalUrl),
      now: t,
    });
  }

  return {
    extractFromLink: fromLink,

    extractFromPage: ({ url, finalUrl, html }: PageInput) => fromHtml(url, finalUrl, html),

    async extractFromScreenshot(input: ScreenshotInput) {
      if (!(IMAGE_TYPES as readonly string[]).includes(input.mimeType)) {
        throw new ExtractionError("JPG, PNG, GIF, WEBP 이미지만 분석할 수 있어요.");
      }
      if (input.data.length > MAX_IMAGE_BYTES) throw new ExtractionError("이미지가 너무 커요(5MB 이하).");
      const t = now();
      const llm = await deps.llm.extract({ image: { mimeType: input.mimeType, data: input.data }, today: todayKst(t) });
      // 스크린샷에서는 모델이 지어낸 이미지 주소를 믿지 않는다. 사진 영역을 잘라 직접 저장한 것만 쓴다.
      const extracted = toExtracted({ ...llm, imageUrl: null }, { source: "screenshot", url: null, knownPrice: null, fallbackImage: null, now: t });
      const box = normalizeBox(llm.imageBox);
      if (box && deps.saveImage) {
        const thumb = await makeThumbnail(input.data, box);
        // SPEC §6: 썸네일은 Storage에 두고 경로만 남긴다(화면 주소는 repo가 만든다)
        if (thumb) extracted.imagePath = await deps.saveImage(thumb);
      }
      return extracted;
    },

    /** 할인 정보는 링크를 다시 분석해서 최신 값으로 갱신 (모델 호출 1회) */
    async fetchDiscount(url: string) {
      return (await fromLink(url)).discount;
    },
  };
}
