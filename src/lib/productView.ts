/**
 * 저장함·카드 화면 계산(순수 함수). 서버·클라이언트 둘 다 쓴다.
 * 날짜는 kst.ts만 쓴다(SPEC §3).
 */
import { CATEGORY_TREE, MAIN_CATEGORIES, type Folder, type MainCategory, type Product } from "@/domain/product";
import { daysBetweenKst, todayKst, toKstYmd } from "./kst";

/** CARD-2: 종료까지 이 일수 이하면 강조. */
export const URGENT_DISCOUNT_DAYS = 2;
/** SAV-1: 폴더 모자이크 사진 수. */
export const FOLDER_COVERS = 3;
/** SAV-1(MVP 선반): 저장함 선반 한 줄에 보여 줄 상품 수. 나머지는 [전체 보기]. */
export const SHELF_ITEMS = 10;

/** 선반 한 칸. */
export type ShelfItem = {
  id: string;
  name: string;
  imageUrl: string | null;
  main: MainCategory;
  price: number;
  mustBuy: boolean;
};

function shelfItem(p: Product): ShelfItem {
  return { id: p.id, name: p.name, imageUrl: p.imageUrl, main: p.category.main, price: currentPrice(p), mustBuy: p.mustBuy };
}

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
  /** 선반 상품(폴더 정렬 순서, 최대 SHELF_ITEMS) */
  items: ShelfItem[];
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
        items: items.slice(0, SHELF_ITEMS).map(shelfItem),
      },
    ];
  });
}

export type MustBuyFolder = { count: number; covers: { id: string; imageUrl: string | null }[]; items: ShelfItem[] };

/** SAV-2: 결정 대기인 무조건 살 것(카테고리 무관)이 있으면 맨 앞 폴더. 없으면 null. 휴지통은 세지 않는다. */
export function mustBuyFolder(list: readonly Product[]): MustBuyFolder | null {
  const items = sortForFolder(list.filter((p) => p.deletedAt === null && p.mustBuy && p.status === "saved"));
  if (items.length === 0) return null;
  return {
    count: items.length,
    covers: items.slice(0, FOLDER_COVERS).map((p) => ({ id: p.id, imageUrl: p.imageUrl })),
    items: items.slice(0, SHELF_ITEMS).map(shelfItem),
  };
}

/**
 * SAV-4·SAV-6: 대분류 폴더 안에 보여 줄 상품. 휴지통은 뺀다.
 * mustBuyOnly = "무조건 살 것 보기"(별 켠 상품만, 상태 무관), sub = 소분류 칩. 정렬은 sortForFolder.
 */
export function filterInFolder(
  list: readonly Product[],
  main: MainCategory,
  opts: { sub: string | null; mustBuyOnly: boolean },
): Product[] {
  return sortForFolder(
    list.filter(
      (p) =>
        p.deletedAt === null &&
        p.category.main === main &&
        (opts.sub === null || p.category.sub === opts.sub) &&
        (!opts.mustBuyOnly || p.mustBuy),
    ),
  );
}

/** SAV-3: 맨 끝 "휴지통 (N)" 항목. 0개면 흐리게. */
export function trashEntry(count: number): { label: string; dim: boolean } {
  return { label: `휴지통 (${count})`, dim: count === 0 };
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

/** 경로 조각을 폴더로: "mustbuy"(무조건 살 것) 또는 대분류. 없으면 null. */
export function parseFolder(param: string): Folder | null {
  return param === "mustbuy" ? "mustbuy" : folderFromParam(param);
}

export function folderHref(folder: Folder): string {
  return `/saved/${encodeURIComponent(folder)}`;
}

/** 선반 상품 → 폴더 안 그 상품 위치(카드 id가 p-<id>). */
export function productHref(folder: Folder, id: string): string {
  return `${folderHref(folder)}#p-${encodeURIComponent(id)}`;
}

/** 무조건 살 것 폴더 이름(SAV-2). */
export const MUST_BUY_LABEL = "무조건 살 것";

