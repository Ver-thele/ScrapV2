/**
 * 저장함·카드 화면 계산(순수 함수). 서버·클라이언트 둘 다 쓴다.
 * 날짜는 kst.ts만 쓴다(SPEC §3).
 */
import { CATEGORY_TREE, MAIN_CATEGORIES, type MainCategory, type Product } from "@/domain/product";
import { daysBetweenKst, todayKst, toKstYmd } from "./kst";

/** CARD-2: 종료까지 이 일수 이하면 강조. */
export const URGENT_DISCOUNT_DAYS = 2;
/** SAV-1: 폴더 모자이크 사진 수. */
export const FOLDER_COVERS = 3;

/** SAV-4: 무조건 살 것 → 결정 대기 → 최신순. */
export function sortForFolder(list: readonly Product[]): Product[] {
  return [...list].sort(
    (a, b) =>
      Number(b.mustBuy) - Number(a.mustBuy) ||
      Number(b.status === "saved") - Number(a.status === "saved") ||
      b.createdAt.localeCompare(a.createdAt),
  );
}

export type FolderSummary = {
  main: MainCategory;
  count: number;
  pending: number;
  covers: { id: string; imageUrl: string | null }[];
};

/** SAV-1: 상품이 있는 대분류만, 분류표 순서. 휴지통은 세지 않는다. */
export function folderSummaries(list: readonly Product[]): FolderSummary[] {
  const live = list.filter((p) => p.deletedAt === null);
  return MAIN_CATEGORIES.flatMap((main) => {
    const items = sortForFolder(live.filter((p) => p.category.main === main));
    if (items.length === 0) return [];
    return [
      {
        main,
        count: items.length,
        pending: items.filter((p) => p.status === "saved").length,
        covers: items.slice(0, FOLDER_COVERS).map((p) => ({ id: p.id, imageUrl: p.imageUrl })),
      },
    ];
  });
}

/** SAV-4: 상품이 있는 소분류(분류표 순서). */
export function subcategoriesOf(main: MainCategory, list: readonly Product[]): string[] {
  return (CATEGORY_TREE[main] as readonly string[]).filter((s) =>
    list.some((p) => p.category.main === main && p.category.sub === s),
  );
}

export type DiscountBadge = { text: string; urgent: boolean };

/** CARD-2: 결정 대기 + 할인 중인 상품의 배지. 일수는 KST 달력 기준. */
export function discountBadge(p: Product, now: Date = new Date()): DiscountBadge | null {
  if (p.status !== "saved" || !p.discount.isOnSale) return null;
  const { endsAt } = p.discount;
  if (!endsAt) return { text: "할인 중 · 종료일 미정", urgent: false };
  if (Date.parse(endsAt) < now.getTime()) return null;
  const days = daysBetweenKst(todayKst(now), toKstYmd(endsAt));
  if (days <= 0) return { text: "할인 오늘 종료", urgent: true };
  return { text: `할인 ${days}일 후 종료`, urgent: days <= URGENT_DISCOUNT_DAYS };
}

/** 지금 파는 값(할인가 우선). */
export function currentPrice(p: Product): number {
  return p.discount.isOnSale && p.discount.salePrice ? p.discount.salePrice : p.price;
}

export function won(n: number): string {
  return `${n.toLocaleString("ko-KR")}원`;
}

/** 폴더 경로 조각(/saved/<대분류>)을 대분류로. 없으면 null. */
export function folderFromParam(param: string): MainCategory | null {
  let name: string;
  try {
    name = decodeURIComponent(param);
  } catch {
    return null;
  }
  return (MAIN_CATEGORIES as readonly string[]).includes(name) ? (name as MainCategory) : null;
}

export function folderHref(main: MainCategory): string {
  return `/saved/${encodeURIComponent(main)}`;
}

/** 대분류 색(tokens.css의 --cat-*). 폴더 점·기본 그림에 쓴다. */
const CATEGORY_COLOR: Record<MainCategory, string> = {
  상의: "var(--cat-top)",
  하의: "var(--cat-bottom)",
  아우터: "var(--cat-outer)",
  원피스: "var(--cat-dress)",
  신발: "var(--cat-shoes)",
  가방: "var(--cat-bag)",
  액세서리: "var(--cat-acc)",
  기타: "var(--cat-etc)",
};
export function categoryColor(main: MainCategory): string {
  return CATEGORY_COLOR[main];
}
