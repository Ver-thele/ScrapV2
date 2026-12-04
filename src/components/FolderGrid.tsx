import Link from "next/link";
import type { MainCategory } from "@/domain/product";
import {
  categoryColor,
  folderHref,
  MUST_BUY_LABEL,
  trashEntry,
  type FolderSummary,
  type MustBuyFolder,
} from "@/lib/productView";
import { HangerIcon, StarIcon, TrashIcon } from "./icons";

function Mosaic({ covers }: { covers: { id: string; imageUrl: string | null }[] }) {
  return (
    <span className={`folder__mosaic folder__mosaic--${covers.length}`} aria-hidden="true">
      {covers.map((c) =>
        c.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img key={c.id} src={c.imageUrl} alt="" loading="lazy" referrerPolicy="no-referrer" />
        ) : (
          <span key={c.id} className="folder__blank">
            <HangerIcon size={22} />
          </span>
        ),
      )}
    </span>
  );
}

/**
 * SAV-1 대분류 폴더(사진 3장 모자이크, "N개 · 결정 대기 N개"),
 * SAV-2 맨 앞 "무조건 살 것" 폴더, SAV-3 맨 끝 "휴지통 (N)" 항목.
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
    <ul className="folder-grid" aria-label="폴더">
      {mustBuy ? (
        <li>
          <Link id="folder-mustbuy" href={folderHref("mustbuy")} className="folder folder--star">
            <Mosaic covers={mustBuy.covers} />
            <span className="folder__info">
              <span className="folder__name">
                <span className="folder__star" aria-hidden="true">
                  <StarIcon size={16} filled />
                </span>
                {MUST_BUY_LABEL}
              </span>
              <span className="folder__meta">{mustBuy.count}개</span>
            </span>
          </Link>
        </li>
      ) : null}
      {folders.map((f) => (
        <li key={f.main}>
          <Link
            id={`folder-${f.main}`}
            href={folderHref(f.main)}
            className={"folder" + (highlight === f.main ? " is-highlight" : "")}
            style={{ "--cat": categoryColor(f.main) } as React.CSSProperties}
          >
            <Mosaic covers={f.covers} />
            <span className="folder__info">
              <span className="folder__name">
                <span className="folder__dot" aria-hidden="true" />
                {f.main}
              </span>
              <span className="folder__meta">
                {f.count}개 · 결정 대기 {f.pending}개
              </span>
            </span>
          </Link>
        </li>
      ))}
      <li>
        <Link href="/trash" className={"folder folder--trash" + (trash.dim ? " is-dim" : "")}>
          <span className="folder__trash-icon" aria-hidden="true">
            <TrashIcon size={22} />
          </span>
          <span className="folder__name">{trash.label}</span>
        </Link>
      </li>
    </ul>
  );
}
