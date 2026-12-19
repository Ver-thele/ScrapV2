import Link from "next/link";
import type { Product } from "@/domain/product";
import type { FolderCard } from "@/lib/productView";
import { CategoryIcon } from "./CategoryArt";
import { StarIcon } from "./icons";

/**
 * SAV-7 메인 폴더 카드 그리드(M9). 카드 = 정사각 모자이크 + 폴더 이름 + "N개 · 결정 대기 N".
 * 카드는 /saved/all, /saved/<폴더>로 가는 링크다.
 */
export function FolderGrid({ cards }: { cards: FolderCard[] }) {
  return (
    <ul className="folder-grid" aria-label="폴더">
      {cards.map((c) => (
        <li key={c.folder}>
          <Link className="folder-card" href={c.href}>
            <FolderMosaic items={c.preview} />
            <span className="folder-card__meta">
              <span className="folder-card__name">
                {c.folder === "mustbuy" ? (
                  <span className="folder-card__star" aria-hidden="true">
                    <StarIcon size={14} filled />
                  </span>
                ) : null}
                {c.label}
              </span>
              <span className="folder-card__count">
                {c.count}개
                {c.folder === "mustbuy" ? null : (
                  <>
                    {" · "}
                    <em>결정 대기 {c.pending}</em>
                  </>
                )}
              </span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** SAV-7 모자이크: 1개 꽉, 2개 좌우 반, 3개 큰 1 + 작은 2, 4개 2×2. 사진 없는 칸은 대분류 선 아이콘. */
export function FolderMosaic({ items }: { items: readonly Product[] }) {
  const shown = items.slice(0, 4);
  return (
    <span className="folder-mosaic" data-n={shown.length} aria-hidden="true">
      {shown.map((p, i) =>
        p.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img key={p.id} className="folder-mosaic__cell" src={p.imageUrl} alt="" loading="lazy" referrerPolicy="no-referrer" />
        ) : (
          <span key={p.id} className="folder-mosaic__cell folder-mosaic__cell--empty">
            <CategoryIcon main={p.category.main} size={shown.length === 1 || (shown.length === 3 && i === 0) ? 32 : 22} />
          </span>
        ),
      )}
    </span>
  );
}
