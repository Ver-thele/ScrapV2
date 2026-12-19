import Link from "next/link";
import type { Folder } from "@/domain/product";
import { trashEntry, type SavedChip } from "@/lib/productView";
import { StarIcon, TrashIcon } from "./icons";

/**
 * SAV-1·SAV-2 저장함 위 칩 줄(M7). 칩은 링크라 폴더 주소(/saved/<폴더>)와 #p-<id> 강조가 그대로 동작한다.
 * 고른 칩에 aria-current="page". 메인(/saved)은 current = null이라 고른 칩이 없다.
 */
export function SavedChips(props: { chips: SavedChip[]; current: Folder | null }) {
  const { chips, current } = props;
  return (
    <nav className="chips chips--folders" aria-label="카테고리">
      {chips.map((c) => (
        <Link key={c.folder} className="chip" href={c.href} aria-current={c.folder === current ? "page" : undefined}>
          {c.folder === "mustbuy" ? (
            <span className="chip__star" aria-hidden="true">
              <StarIcon size={13} filled />
            </span>
          ) : null}
          <span>{c.label}</span>
          <span className="chip__count">{c.count}</span>
        </Link>
      ))}
    </nav>
  );
}

/** SAV-3 그리드 아래 "휴지통 (N)" 링크. 0개면 흐리게. */
export function TrashLink({ count }: { count: number }) {
  const trash = trashEntry(count);
  return (
    <p className="trash-link-row">
      <Link href="/trash" className={"trash-row" + (trash.dim ? " is-dim" : "")}>
        <TrashIcon size={16} />
        <span>{trash.label}</span>
      </Link>
    </p>
  );
}
