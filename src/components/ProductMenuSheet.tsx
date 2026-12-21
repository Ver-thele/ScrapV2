"use client";

import { useEffect, useRef, useState } from "react";
import type { Product } from "@/domain/product";
import { todayKst, toKstYmd } from "@/lib/kst";
import { discountBadge } from "@/lib/productView";
import { DiscountNote } from "./DiscountNote";
import { CalendarIcon, ExternalIcon, RefreshIcon, TrashIcon } from "./icons";

export type CardBusy = null | "status" | "refresh" | "end" | "delete" | "star";

/** "2026-12-21" → "12월 21일" (문자열만 다룬다. 시간대 API 없음). */
function shortDate(ymd: string): string {
  const [, m, d] = ymd.split("-");
  return `${Number(m)}월 ${Number(d)}일`;
}

/**
 * 상품 카드 ⋯ 메뉴(M7 바텀시트, 데스크톱은 가운데 창). CARD-4 할인 다시 확인, CARD-5 종료일, 쇼핑몰에서 보기, CARD-6 삭제.
 * 열고 닫기는 카드가 정한다(open). Esc·바깥 누르기·[닫기]는 onClose.
 */
export function ProductMenuSheet(props: {
  product: Product;
  open: boolean;
  busy: CardBusy;
  onClose: () => void;
  onRefresh: () => void;
  /** 성공하면 true를 돌려준다. null이면 종료일 미정으로. */
  onSaveEnd: (endsOn: string | null) => Promise<boolean> | void;
  onDelete: () => void;
}) {
  const { product: p, open, busy, onClose, onRefresh, onSaveEnd, onDelete } = props;
  const dialog = useRef<HTMLDialogElement>(null);
  const [editing, setEditing] = useState(false);
  const [endsOn, setEndsOn] = useState("");

  const isScreenshot = p.source === "screenshot" || !p.url;
  const canSetEnd = p.status === "saved" && p.discount.isOnSale;
  const endYmd = p.discount.endsAt ? toKstYmd(p.discount.endsAt) : null;
  const badge = discountBadge(p);

  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
    if (!open) setEditing(false);
  }, [open]);

  async function saveEnd(value: string | null) {
    const ok = await onSaveEnd(value);
    if (ok) setEditing(false);
  }

  return (
    <dialog
      ref={dialog}
      className="sheet"
      aria-labelledby={`menu-${p.id}`}
      onClose={onClose}
      onClick={(e) => {
        // 바깥(backdrop)을 누르면 닫는다
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="sheet__body">
        <div className="sheet__head">
          <div className="sheet__thumb">
            {p.imageUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={p.imageUrl} alt="" referrerPolicy="no-referrer" />
            ) : null}
          </div>
          <div className="sheet__info">
            {p.brand ? <p className="sheet__brand">{p.brand}</p> : null}
            <h2 className="sheet__title" id={`menu-${p.id}`}>
              {p.name}
            </h2>
            {badge ? <p className="sheet__sub">{badge.text}</p> : null}
          </div>
        </div>

        <ul className="sheet__list">
          {canSetEnd ? (
            <li>
              <button
                type="button"
                className="sheet__item"
                aria-expanded={editing}
                disabled={!!busy}
                onClick={() => {
                  setEndsOn(endYmd ?? todayKst());
                  setEditing((v) => !v);
                }}
              >
                <CalendarIcon size={20} />
                <span>할인 종료일</span>
                <span className="sheet__value">{endYmd ? shortDate(endYmd) : "모름"}</span>
              </button>
              <DiscountNote className="sheet__note" />
              {editing ? (
                <div className="sheet__edit">
                  <label className="visually-hidden" htmlFor={`ends-${p.id}`}>
                    할인 종료일
                  </label>
                  <input
                    id={`ends-${p.id}`}
                    className="date-input"
                    type="date"
                    value={endsOn}
                    min={todayKst()}
                    onChange={(e) => setEndsOn(e.target.value)}
                  />
                  <div className="sheet__edit-actions">
                    <button
                      type="button"
                      className="btn btn--small btn--primary"
                      disabled={!!busy || !endsOn}
                      onClick={() => void saveEnd(endsOn)}
                    >
                      저장
                    </button>
                    {endYmd ? (
                      <button type="button" className="text-btn" disabled={!!busy} onClick={() => void saveEnd(null)}>
                        모름으로
                      </button>
                    ) : null}
                  </div>
                </div>
              ) : null}
            </li>
          ) : null}
          <li>
            <button
              type="button"
              className={"sheet__item" + (isScreenshot ? " is-dim" : "")}
              aria-disabled={isScreenshot || undefined}
              disabled={!!busy}
              onClick={onRefresh}
            >
              <RefreshIcon size={20} />
              <span>{busy === "refresh" ? "확인 중…" : "할인 다시 확인"}</span>
            </button>
          </li>
          {p.url ? (
            <li>
              <a className="sheet__item" href={p.url} target="_blank" rel="noopener noreferrer">
                <ExternalIcon size={20} />
                <span>쇼핑몰에서 보기</span>
              </a>
            </li>
          ) : null}
          <li>
            <button type="button" className="sheet__item sheet__item--danger" disabled={!!busy} onClick={onDelete}>
              <TrashIcon size={20} />
              <span>삭제</span>
            </button>
          </li>
        </ul>

        <button type="button" className="btn sheet__close" onClick={onClose}>
          닫기
        </button>
      </div>
    </dialog>
  );
}
