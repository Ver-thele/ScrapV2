import Link from "next/link";
import type { Folder, MainCategory } from "@/domain/product";
import {
  folderHref,
  MUST_BUY_LABEL,
  productHref,
  trashEntry,
  won,
  type FolderSummary,
  type MustBuyFolder,
  type ShelfItem,
} from "@/lib/productView";
import { CategoryIcon } from "./CategoryArt";
import { StarIcon, TrashIcon } from "./icons";

/** 선반 한 줄: 제목·개수·[전체 보기] + 가로로 넘기는 상품. 상품을 누르면 그 폴더의 그 상품 위치로 간다. */
function Shelf(props: { id: string; folder: Folder; title: React.ReactNode; meta: string; items: ShelfItem[]; highlight: boolean }) {
  const { id, folder, title, meta, items, highlight } = props;
  const href = folderHref(folder);
  return (
    <li id={id} className={"shelf" + (highlight ? " is-highlight" : "")}>
      <div className="shelf__head">
        <h2 className="shelf__title">
          <Link href={href}>{title}</Link>
          <span className="shelf__meta">{meta}</span>
        </h2>
        <Link className="shelf__all" href={href} aria-label={`${typeof title === "string" ? title : MUST_BUY_LABEL} 전체 보기`}>
          전체 보기 →
        </Link>
      </div>
      <ul className="shelf__row">
        {items.map((it) => (
          <li key={it.id} className="shelf__cell">
            <Link className="shelf__item" href={productHref(folder, it.id)}>
              <span className="shelf__thumb">
                {it.imageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={it.imageUrl} alt="" loading="lazy" referrerPolicy="no-referrer" />
                ) : (
                  <CategoryIcon main={it.main} size={26} />
                )}
                {it.mustBuy ? (
                  <span className="shelf__star" aria-label="무조건 살 것">
                    <StarIcon size={11} filled />
                  </span>
                ) : null}
              </span>
              <span className="shelf__name">{it.name}</span>
              <span className="shelf__price">{won(it.price)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </li>
  );
}

/**
 * SAV-1 저장함 선반(MVP): 대분류마다 한 줄("N개 · 결정 대기 N개"),
 * SAV-2 맨 위 "무조건 살 것" 선반, SAV-3 맨 끝 "휴지통 (N)" 줄.
 */
export function FolderGrid(props: {
  folders: FolderSummary[];
  mustBuy: MustBuyFolder | null;
  trashCount: number;
  highlight: MainCategory | null;
}) {
  const { folders, mustBuy, trashCount, highlight } = props;
  const trash = trashEntry(trashCount);
  return (
    <ul className="shelves" aria-label="폴더">
      {mustBuy ? (
        <Shelf
          id="folder-mustbuy"
          folder="mustbuy"
          title={
            <>
              <span className="shelf__title-star" aria-hidden="true">
                <StarIcon size={15} filled />
              </span>
              {MUST_BUY_LABEL}
            </>
          }
          meta={`${mustBuy.count}개`}
          items={mustBuy.items}
          highlight={false}
        />
      ) : null}
      {folders.map((f) => (
        <Shelf
          key={f.main}
          id={`folder-${f.main}`}
          folder={f.main}
          title={f.main}
          meta={`${f.count}개 · 결정 대기 ${f.pending}개`}
          items={f.items}
          highlight={highlight === f.main}
        />
      ))}
      <li className="shelves__trash">
        <Link href="/trash" className={"trash-row" + (trash.dim ? " is-dim" : "")}>
          <TrashIcon size={18} />
          <span>{trash.label}</span>
        </Link>
      </li>
    </ul>
  );
}
