import Link from "next/link";
import type { MainCategory } from "@/domain/product";
import { categoryColor, folderHref, type FolderSummary } from "@/lib/productView";
import { HangerIcon } from "./icons";

/** SAV-1 대분류 폴더: 사진 3장 모자이크, "N개 · 결정 대기 N개". */
export function FolderGrid({ folders, highlight }: { folders: FolderSummary[]; highlight: MainCategory | null }) {
  return (
    <ul className="folder-grid" aria-label="폴더">
      {folders.map((f) => (
        <li key={f.main}>
          <Link
            id={`folder-${f.main}`}
            href={folderHref(f.main)}
            className={"folder" + (highlight === f.main ? " is-highlight" : "")}
            style={{ "--cat": categoryColor(f.main) } as React.CSSProperties}
          >
            <span className={`folder__mosaic folder__mosaic--${f.covers.length}`} aria-hidden="true">
              {f.covers.map((c) =>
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
    </ul>
  );
}
