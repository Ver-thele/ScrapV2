/**
 * 도메인 타입의 정본(SPEC §5). S0에서는 분류표와 enum만 둔다. Product 스키마 본체는 S1.
 * 카테고리 분류표는 One-way door(SPEC §2): 바꾸려면 먼저 묻고 마이그레이션도 같이 바꾼다.
 */
import { z } from "zod";

/**
 * 대분류 > 소분류. 패션 7개는 이전 contracts/product.ts 그대로, EXT-2(MVP)에서 쇼핑 전반 5개를 더했다(0003_mvp.sql).
 * M8(0004_taxonomy_sources.sql)에서 쿠팡·네이버 상품을 위해 넓혔다: 언더웨어·홈웨어·반려동물·유아·출산 대분류,
 * 소분류 몇 개, 소분류가 둘 이상인 대분류의 '기타'(맨 끝). 이름 바꾸기·삭제 없이 더하기만 했다(기존 상품 그대로 통과).
 * 대분류 이름은 폴더 주소(/saved/<대분류>)에 들어가므로 '/'를 쓰지 않는다. 기타는 맨 끝.
 */
export const CATEGORY_TREE = {
  상의: ["니트", "티셔츠", "셔츠", "맨투맨/후드", "기타"],
  하의: ["데님", "슬랙스", "팬츠", "스커트", "기타"],
  아우터: ["코트", "자켓", "패딩", "가디건", "기타"],
  원피스: ["원피스"],
  "언더웨어·홈웨어": ["속옷", "잠옷/홈웨어", "양말"],
  신발: ["구두", "단화", "스니커즈", "부츠", "샌들/슬리퍼", "기타"],
  가방: ["백팩", "숄더/토트", "크로스", "기타"],
  액세서리: ["모자", "목도리/장갑", "주얼리", "벨트", "기타"],
  뷰티: ["스킨케어", "메이크업", "헤어/바디", "향수", "기타"],
  식품: ["신선식품", "가공식품", "음료/간식", "건강식품", "기타"],
  "디지털·가전": ["휴대폰/태블릿", "컴퓨터", "음향", "카메라", "웨어러블", "생활가전", "주방가전", "기타"],
  리빙: ["가구", "주방", "침구", "욕실/청소", "생활용품", "인테리어", "기타"],
  "취미·스포츠": ["운동", "캠핑/아웃도어", "도서/문구", "게임/취미", "기타"],
  반려동물: ["사료/간식", "용품", "기타"],
  "유아·출산": ["기저귀/위생", "의류", "장난감/용품", "기타"],
  기타: ["기타"],
} as const;

export type MainCategory = keyof typeof CATEGORY_TREE;
export const MAIN_CATEGORIES = Object.keys(CATEGORY_TREE) as MainCategory[];

export const MainCategorySchema = z.enum(MAIN_CATEGORIES as [MainCategory, ...MainCategory[]]);

export const CategorySchema = z
  .object({ main: MainCategorySchema, sub: z.string() })
  .refine((c) => (CATEGORY_TREE[c.main] as readonly string[]).includes(c.sub), {
    message: "소분류가 분류표에 없어요",
  });
export type Category = z.infer<typeof CategorySchema>;

/** M8: 쿠팡·네이버 쇼핑 상품을 따로 센다(0004). 안드로이드 앱이 기기에서 읽은 페이지의 도착 주소로 정한다. */
export const SOURCES = ["musinsa", "29cm", "wconcept", "coupang", "naver", "screenshot", "other"] as const;
export const SEASONS = ["spring", "summer", "fall", "winter"] as const;
export const FORMALITY = ["casual", "smart_casual", "formal"] as const;
export const STATUSES = ["saved", "purchased", "dropped"] as const;

export const SourceSchema = z.enum(SOURCES);
export const SeasonSchema = z.enum(SEASONS);
export const FormalitySchema = z.enum(FORMALITY);
export const StatusSchema = z.enum(STATUSES);

export type ProductSource = z.infer<typeof SourceSchema>;
export type Season = z.infer<typeof SeasonSchema>;
export type Formality = z.infer<typeof FormalitySchema>;
export type ProductStatus = z.infer<typeof StatusSchema>;

// ─────────────────────────────────────────────────────────────
// Product (S1). 모양은 이전 contracts/product.ts(category·attributes·discount 중첩)를 따른다.
// DB 행 ↔ 도메인 변환은 repo 안에서만 한다.
// ─────────────────────────────────────────────────────────────

/** 일정 매칭(SCH)에 쓰는 속성. 모르면 비워 둔다. */
export const AttributesSchema = z.object({
  season: z.array(SeasonSchema).default([]),
  color: z.string().nullable().default(null),
  formality: FormalitySchema.nullable().default(null),
  style_tags: z.array(z.string()).default([]),
});
export type Attributes = z.infer<typeof AttributesSchema>;

/** endsAt이 null이면 종료일 미정 또는 상시 가격. */
export const DiscountSchema = z.object({
  isOnSale: z.boolean(),
  salePrice: z.number().nonnegative().nullable(),
  endsAt: z.iso.datetime({ offset: true }).nullable(),
  fetchedAt: z.iso.datetime({ offset: true }),
});
export type Discount = z.infer<typeof DiscountSchema>;

export const ProductSchema = z.object({
  id: z.string().min(1),
  source: SourceSchema,
  url: z.url().nullable(), // 스크린샷이면 null
  name: z.string().min(1),
  brand: z.string().nullable(),
  /**
   * 화면에서 쓰는 사진 주소: 링크 상품은 외부 주소, 스크린샷은 /api/images/<uuid>.webp.
   * Storage 경로(<device_id>/…)는 기기 코드가 들어 있어 도메인 밖(repo)에만 둔다.
   */
  imageUrl: z.string().nullable(),
  price: z.number().int().nonnegative(),
  originalPrice: z.number().int().nonnegative().nullable(),
  currency: z.literal("KRW"),
  category: CategorySchema,
  attributes: AttributesSchema,
  discount: DiscountSchema,
  status: StatusSchema,
  mustBuy: z.boolean(),
  /** 쓰지 않음(SPEC §5): 메모 기능은 뺐고 컬럼만 남겼다. 항상 null. */
  mustBuyNote: z.string().nullable(),
  mustBuyAt: z.iso.datetime({ offset: true }).nullable(),
  /** not null이면 휴지통 */
  deletedAt: z.iso.datetime({ offset: true }).nullable(),
  createdAt: z.iso.datetime({ offset: true }),
  updatedAt: z.iso.datetime({ offset: true }),
});
export type Product = z.infer<typeof ProductSchema>;

/**
 * 분석기가 돌려주는 값. 저장할 때 id·status·mustBuy·타임스탬프가 붙어 Product가 된다.
 * category가 null이면 규칙 분류기가 name으로 정한다.
 * imagePath: 스크린샷 썸네일을 저장한 Storage 경로(서버 안에서만 쓰고 화면에는 내보내지 않는다).
 */
export const ExtractedProductSchema = ProductSchema.omit({
  id: true,
  status: true,
  mustBuy: true,
  mustBuyNote: true,
  mustBuyAt: true,
  deletedAt: true,
  createdAt: true,
  updatedAt: true,
  category: true,
}).extend({
  category: CategorySchema.nullable(),
  imagePath: z.string().nullable().default(null),
});
export type ExtractedProduct = z.infer<typeof ExtractedProductSchema>;
export type ExtractedProductInput = z.input<typeof ExtractedProductSchema>;

// ─────────────────────────────────────────────────────────────
// API 형식 (SPEC §9)
// ─────────────────────────────────────────────────────────────

/** 폴더 = 대분류, mustbuy(S2) 또는 all(전체 상품, M9). */
export const FolderSchema = z.union([MainCategorySchema, z.literal("mustbuy"), z.literal("all")]);
export type Folder = z.infer<typeof FolderSchema>;

/** SPEC §14 PAGE: 안드로이드 앱이 기기 WebView로 읽어 잘라 보낸 페이지. 쇼핑몰 내용이라 신뢰하지 않는 데이터다. */
export const PAGE_HTML_MAX = 500_000;
export const PageDigestSchema = z.object({
  finalUrl: z.url({ protocol: /^https?$/ }).max(2000),
  html: z.string().min(1).max(PAGE_HTML_MAX),
});
export type PageDigest = z.infer<typeof PageDigestSchema>;

export const AddLinkRequestSchema = z.object({ url: z.string().min(1).max(2000), page: PageDigestSchema.optional() });

export const ProductNoticeSchema = z.enum(["restored", "duplicate"]);
export type ProductNotice = z.infer<typeof ProductNoticeSchema>;

export const AddProductResponseSchema = z.object({
  product: ProductSchema,
  notice: ProductNoticeSchema.optional(),
});
export type AddProductResponse = z.infer<typeof AddProductResponseSchema>;

export const ProductListResponseSchema = z.object({ products: z.array(ProductSchema) });
export type ProductListResponse = z.infer<typeof ProductListResponseSchema>;

export const ProductResponseSchema = z.object({ product: ProductSchema });
export type ProductResponse = z.infer<typeof ProductResponseSchema>;

/** PATCH /api/products/:id (SPEC §9). */
export const ProductPatchSchema = z.union([
  z.object({ status: StatusSchema }).strict(),
  z.object({ refreshDiscount: z.literal(true) }).strict(),
  z.object({ discountEndsOn: z.string().nullable() }).strict(),
  z.object({ mustBuy: z.boolean() }).strict(),
  // CARD-7 (M12): 링크 넣기·바꾸기. 검사(http(s)·중복)는 서버 서비스가 한다
  z.object({ url: z.string().min(1).max(2000) }).strict(),
]);
export type ProductPatch = z.infer<typeof ProductPatchSchema>;

/** DELETE /api/trash/:id */
export const OkResponseSchema = z.object({ ok: z.literal(true) });
/** DELETE /api/trash (휴지통 비우기) */
export const TrashEmptiedResponseSchema = z.object({ removed: z.number().int().nonnegative() });

/** code: needs_page = 서버가 링크로 못 읽는 쇼핑몰이라 앱이 기기에서 읽어 page와 함께 다시 보내야 한다(SPEC §14). */
export const ErrorCodeSchema = z.enum(["needs_page"]);
export type ErrorCode = z.infer<typeof ErrorCodeSchema>;
export const ErrorResponseSchema = z.object({ error: z.string(), code: ErrorCodeSchema.optional() });
export type ErrorResponse = z.infer<typeof ErrorResponseSchema>;
