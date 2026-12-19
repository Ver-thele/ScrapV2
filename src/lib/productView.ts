/**
 * 저장함·카드 화면 계산(순수 함수). 서버·클라이언트 둘 다 쓴다.
 * 날짜는 kst.ts만 쓴다(SPEC §3).
 */
import { CATEGORY_TREE, MAIN_CATEGORIES, type Folder, type MainCategory, type Product } from "@/domain/product";
import { daysBetweenKst, todayKst, toKstYmd } from "./kst";

/** CARD-2: 종료까지 이 일수 이하면 강조. */
export const URGENT_DISCOUNT_DAYS = 2;

/** SAV-4: 무조건 살 것 → 결정 대기 → 최신순. */
export function sortForFolder(list: readonly Product[]): Product[] {
  return [...list].sort(
    (a, b) =>
      Number(b.mustBuy) - Number(a.mustBuy) ||
      Number(b.status === "saved") - Number(a.status === "saved") ||
      b.createdAt.localeCompare(a.createdAt),
  );
}

export type FolderSummary = { main: MainCategory; count: number; pending: number };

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
      },
    ];
  });
}

export type MustBuyFolder = { count: number };

/** SAV-2: 결정 대기인 무조건 살 것(카테고리 무관)이 있으면 맨 앞 폴더. 없으면 null. 휴지통은 세지 않는다. */
export function mustBuyFolder(list: readonly Product[]): MustBuyFolder | null {
  const items = sortForFolder(list.filter((p) => p.deletedAt === null && p.mustBuy && p.status === "saved"));
  if (items.length === 0) return null;
  return { count: items.length };
}

/** SAV-1 [전체] 그리드: 휴지통을 빼고 SAV-4 정렬. */
export function allSaved(list: readonly Product[]): Product[] {
  return sortForFolder(list.filter((p) => p.deletedAt === null));
}

export type SavedChip = { folder: Folder; label: string; count: number; href: string };

/**
 * SAV-1·SAV-2 저장함 위 칩 줄(M7): [전체] → [무조건 살 것](결정 대기 별 상품이 있을 때) → 상품이 있는 대분류(분류표 순서).
 * 개수는 휴지통을 뺀다. 칩은 /saved, /saved/<폴더>로 가는 링크다.
 */
export function savedChips(list: readonly Product[]): SavedChip[] {
  const live = list.filter((p) => p.deletedAt === null);
  const must = mustBuyFolder(live);
  return [
    { folder: "all", label: "전체", count: live.length, href: folderHref("all") },
    ...(must ? [{ folder: "mustbuy" as const, label: MUST_BUY_LABEL, count: must.count, href: folderHref("mustbuy") }] : []),
    ...folderSummaries(live).map((f) => ({ folder: f.main, label: f.main, count: f.count, href: folderHref(f.main) })),
  ];
}

/** SAV-7: 모자이크에 쓰는 상품 수(2×2). */
export const MOSAIC_MAX = 4;

export type FolderCard = {
  folder: Folder;
  label: string;
  href: string;
  /** 휴지통을 뺀 전부(끝난 상품 포함). */
  count: number;
  /** 결정 대기. */
  pending: number;
  /** SAV-4 정렬 앞 MOSAIC_MAX개. */
  preview: Product[];
};

/**
 * SAV-7 메인 폴더 카드(M9): [무조건 살 것](결정 대기 별 상품이 있을 때) → [전체] → 상품이 있는 대분류(분류표 순서).
 * 휴지통은 빼고, 모자이크는 그 폴더의 SAV-4 정렬 앞 4개. 상품이 없으면 빈 배열.
 */
export function folderCards(list: readonly Product[]): FolderCard[] {
  const live = list.filter((p) => p.deletedAt === null);
  if (live.length === 0) return [];
  const card = (folder: Folder, label: string, items: readonly Product[]): FolderCard => {
    const sorted = sortForFolder(items);
    return {
      folder,
      label,
      href: folderHref(folder),
      count: sorted.length,
      pending: sorted.filter((p) => p.status === "saved").length,
      preview: sorted.slice(0, MOSAIC_MAX),
    };
  };
  const must = live.filter((p) => p.mustBuy && p.status === "saved");
  return [
    ...(must.length > 0 ? [card("mustbuy", MUST_BUY_LABEL, must)] : []),
    card("all", "전체", live),
    ...folderSummaries(live).map((f) => card(f.main, f.main, live.filter((p) => p.category.main === f.main))),
  ];
}

/** SAV-4: 대분류 폴더 안에 보여 줄 상품(sub = 소분류 칩, null이면 전부). 휴지통은 뺀다. 정렬은 sortForFolder. */
export function filterInFolder(list: readonly Product[], main: MainCategory, sub: string | null): Product[] {
  return sortForFolder(
    list.filter((p) => p.deletedAt === null && p.category.main === main && (sub === null || p.category.sub === sub)),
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

/** CARD-2: 결정 대기 + 할인 중인 상품의 사진 위 배지(짧게). 일수는 KST 달력 기준. */
export function discountBadge(p: Product, now: Date = new Date()): DiscountBadge | null {
  if (p.status !== "saved" || !p.discount.isOnSale) return null;
  const { endsAt } = p.discount;
  if (!endsAt) return { text: "할인 중", urgent: false };
  if (Date.parse(endsAt) < now.getTime()) return null;
  const days = daysBetweenKst(todayKst(now), toKstYmd(endsAt));
  if (days <= 0) return { text: "오늘 마감", urgent: true };
  return { text: `${days}일 남음`, urgent: days <= URGENT_DISCOUNT_DAYS };
}

/** 지금 파는 값(할인가 우선). */
export function currentPrice(p: Product): number {
  return p.discount.isOnSale && p.discount.salePrice ? p.discount.salePrice : p.price;
}

/** CARD-1: 할인율(%). 할인 중이고 정가가 지금 값보다 비쌀 때만, 반올림해서 1% 이상일 때만. */
export function discountPercent(p: Product): number | null {
  if (!p.discount.isOnSale || !p.originalPrice) return null;
  const now = currentPrice(p);
  if (p.originalPrice <= now) return null;
  const pct = Math.round((1 - now / p.originalPrice) * 100);
  return pct >= 1 ? pct : null;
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

/** 경로 조각을 폴더로: "mustbuy"(무조건 살 것), "all"(전체) 또는 대분류. 없으면 null. */
export function parseFolder(param: string): Folder | null {
  return param === "mustbuy" || param === "all" ? param : folderFromParam(param);
}

export function folderHref(folder: Folder): string {
  return `/saved/${encodeURIComponent(folder)}`;
}

/** 폴더 화면 제목·메타 제목. */
export function folderLabel(folder: Folder): string {
  return folder === "mustbuy" ? MUST_BUY_LABEL : folder === "all" ? "전체" : folder;
}

/** 무조건 살 것 폴더 이름(SAV-2). */
export const MUST_BUY_LABEL = "무조건 살 것";

