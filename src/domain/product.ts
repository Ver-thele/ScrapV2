/**
 * 도메인 타입의 정본(SPEC §5). S0에서는 분류표와 enum만 둔다. Product 스키마 본체는 S1.
 * 카테고리 분류표는 One-way door(SPEC §2): 바꾸려면 먼저 묻고 마이그레이션도 같이 바꾼다.
 */
import { z } from "zod";

/** 대분류 > 소분류. 이전 contracts/product.ts의 CATEGORY_TREE 그대로. */
export const CATEGORY_TREE = {
  상의: ["니트", "티셔츠", "셔츠", "맨투맨/후드"],
  하의: ["데님", "슬랙스", "팬츠", "스커트"],
  아우터: ["코트", "자켓", "패딩", "가디건"],
  원피스: ["원피스"],
  신발: ["구두", "단화", "스니커즈", "부츠"],
  가방: ["백팩", "숄더/토트", "크로스"],
  액세서리: ["모자", "목도리/장갑", "주얼리", "벨트"],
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

export const SOURCES = ["musinsa", "29cm", "wconcept", "screenshot", "other"] as const;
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
