"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { Product } from "@/domain/product";
import { deleteForever, emptyTrash, restoreProduct } from "@/lib/clientApi";
import { categoryColor, currentPrice, folderHref, won } from "@/lib/productView";
import { TRASH_DAYS, trashDaysLeft } from "@/lib/trash";
import { ChevronLeftIcon, HangerIcon, TrashIcon } from "./icons";
import { useToast } from "./Toast";

/**
 * SPEC §8.4 휴지통(/trash). TR-3: 최근 삭제 순(서버가 정렬해서 준다), 카드마다 "N일 후 영구 삭제"와
 * [복원] [영구 삭제], 위쪽에 [휴지통 비우기](확인창). 30일이 지난 상품은 서버가 조회할 때 정리한다(TR-4).
 */
export function TrashView({ initialProducts }: { initialProducts: Product[] }) {
  const [products, setProducts] = useState(initialProducts);
  const [busy, setBusy] = useState<string | null>(null); // 상품 id 또는 "all"
  const { show } = useToast();

  useEffect(() => setProducts(initialProducts), [initialProducts]);

  async function act(key: string, fn: () => Promise<void>) {
    if (busy) return;
    setBusy(key);
    try {
      await fn();
    } catch (e) {
      show({ text: e instanceof Error ? e.message : "잠시 후 다시 시도해 주세요.", error: true });
    } finally {
      setBusy(null);
    }
  }

  const restore = (p: Product) =>
    act(p.id, async () => {
      const back = await restoreProduct(p.id);
      setProducts((prev) => prev.filter((x) => x.id !== p.id));
      show({ text: "저장함으로 복원했어요", action: { label: "보러 가기", href: folderHref(back.category.main) } });
    });

  // 영구 삭제는 되돌릴 수 없지만, SPEC §8.4는 확인창을 [휴지통 비우기]에만 둔다
  const removeForever = (p: Product) =>
    act(p.id, async () => {
      await deleteForever(p.id);
      setProducts((prev) => prev.filter((x) => x.id !== p.id));
      show({ text: "영구 삭제했어요" });
    });

  const empty = () => {
    if (!window.confirm(`휴지통의 상품 ${products.length}개를 모두 영구 삭제할까요? 되돌릴 수 없어요.`)) return;
    void act("all", async () => {
      const removed = await emptyTrash();
      setProducts([]);
      show({ text: `휴지통을 비웠어요 (${removed}개)` });
    });
  };

  return (
    <div className="page">
      <Link className="back-link" href="/saved">
        <ChevronLeftIcon size={18} />
        저장함
      </Link>
      <div className="page__head">
        <h1 className="page__title">휴지통</h1>
        <p className="page__count">{TRASH_DAYS}일 동안 보관돼요. 그 뒤에는 완전히 사라져요.</p>
      </div>

      {products.length > 0 ? (
        <div className="trash-bar">
          <button type="button" className="btn btn--small btn--danger-outline" disabled={busy !== null} onClick={empty}>
            <TrashIcon size={16} />
            휴지통 비우기
          </button>
        </div>
      ) : (
        <section className="card empty" aria-live="polite">
          <div className="empty__icon">
            <TrashIcon size={28} />
          </div>
          <p className="empty__text">휴지통이 비어 있어요</p>
        </section>
      )}

      <ul className="trash-list" aria-label="휴지통 상품">
        {products.map((p) => (
          <li key={p.id} className="trash-item">
            <div className="trash-item__photo">
              {p.imageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={p.imageUrl} alt="" loading="lazy" referrerPolicy="no-referrer" />
              ) : (
                <span className="product__placeholder" style={{ "--cat": categoryColor(p.category.main) } as React.CSSProperties}>
                  <HangerIcon size={28} />
                </span>
              )}
            </div>
            <div className="trash-item__body">
              {p.brand ? <p className="product__brand">{p.brand}</p> : null}
              <h3 className="product__name">{p.name}</h3>
              <p className="product__price">
                <strong>{won(currentPrice(p))}</strong>
              </p>
              <p className="trash-item__left" suppressHydrationWarning>
                {p.deletedAt ? `${trashDaysLeft(p.deletedAt)}일 후 영구 삭제` : null}
              </p>
              <div className="trash-item__actions">
                <button type="button" className="btn btn--small btn--primary" disabled={busy !== null} onClick={() => void restore(p)}>
                  복원
                </button>
                <button
                  type="button"
                  className="btn btn--small btn--danger-outline"
                  disabled={busy !== null}
                  aria-label={`${p.name} 영구 삭제`}
                  onClick={() => void removeForever(p)}
                >
                  영구 삭제
                </button>
              </div>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
