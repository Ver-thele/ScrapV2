"use client";

import { useState } from "react";
import type { Product, ProductPatch } from "@/domain/product";
import { deleteProduct, patchProduct } from "@/lib/clientApi";
import { todayKst, toKstYmd } from "@/lib/kst";
import { categoryColor, currentPrice, discountBadge, won } from "@/lib/productView";
import { CalendarIcon, HangerIcon, RefreshIcon, StarIcon, TrashIcon } from "./icons";

export const SCREENSHOT_REFRESH_HINT = "링크로 담은 상품만 할인 새로고침이 가능해요";

/**
 * SPEC §8.2 상품 카드. CARD-1 사진·브랜드·이름·가격·소분류, CARD-2 할인 배지, CARD-3 결정,
 * CARD-4 할인 새로고침, CARD-5 종료일, CARD-6 사진 오른쪽 위 무조건 살 것 토글(MB-1·MB-2)과 삭제(TR-1: 확인창 없이 휴지통으로,
 * 5초 되돌리기는 onDeleted를 받는 화면이 맡는다).
 */
export function ProductCard(props: {
  product: Product;
  highlight?: boolean;
  onChanged: (p: Product) => void;
  onDeleted: (p: Product) => void;
  onMessage: (text: string) => void;
}) {
  const { product: p, highlight, onChanged, onDeleted, onMessage } = props;
  const [busy, setBusy] = useState<null | "status" | "refresh" | "end" | "delete" | "star">(null);
  const [editing, setEditing] = useState(false);
  const [endsOn, setEndsOn] = useState("");

  const badge = discountBadge(p);
  const canSetEnd = p.status === "saved" && p.discount.isOnSale;
  const isScreenshot = p.source === "screenshot" || !p.url;
  const onSale = p.discount.isOnSale && p.discount.salePrice !== null;

  /** 성공하면 true. 실패 문장은 토스트로 보여 준다. */
  async function run(kind: NonNullable<typeof busy>, fn: () => Promise<void>): Promise<boolean> {
    if (busy) return false;
    setBusy(kind);
    try {
      await fn();
      return true;
    } catch (e) {
      onMessage(e instanceof Error ? e.message : "잠시 후 다시 시도해 주세요.");
      return false;
    } finally {
      setBusy(null);
    }
  }
  const patch = (kind: NonNullable<typeof busy>, body: ProductPatch) =>
    run(kind, async () => onChanged(await patchProduct(p.id, body)));

  const photo = (
    <>
      {p.imageUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img className="product__img" src={p.imageUrl} alt="" loading="lazy" referrerPolicy="no-referrer" />
      ) : (
        <span className="product__placeholder" style={{ "--cat": categoryColor(p.category.main) } as React.CSSProperties}>
          <HangerIcon size={36} />
        </span>
      )}
      {badge ? <span className={"product__badge" + (badge.urgent ? " product__badge--urgent" : "")}>{badge.text}</span> : null}
    </>
  );

  return (
    <article
      className={"product" + (p.status !== "saved" ? " product--done" : "") + (highlight ? " is-highlight" : "")}
      aria-label={p.name}
    >
      <div className="product__top">
      {p.url ? (
        <a className="product__photo" href={p.url} target="_blank" rel="noopener noreferrer" aria-label={`${p.name} 상품 페이지 새 탭으로 열기`}>
          {photo}
        </a>
      ) : (
        <div className="product__photo">{photo}</div>
      )}
        {/* MB-1: 사진 오른쪽 위. 누르면 바로 켜고 끈다(링크 안에 버튼을 넣을 수 없어 사진 바깥 형제로 둔다) */}
        <button
          type="button"
          className={"product__star-btn" + (p.mustBuy ? " is-on" : "")}
          aria-pressed={p.mustBuy}
          disabled={!!busy}
          onClick={() => void patch("star", { mustBuy: !p.mustBuy })}
        >
          <StarIcon size={14} filled={p.mustBuy} />
          무조건 살 것
        </button>
      </div>

      <div className="product__body">
        {p.brand ? <p className="product__brand">{p.brand}</p> : null}
        <h3 className="product__name">{p.name}</h3>
        <p className="product__price">
          <strong>{won(currentPrice(p))}</strong>
          {onSale && p.originalPrice ? (
            <>
              <span className="visually-hidden">정가</span>
              <s className="product__orig">{won(p.originalPrice)}</s>
            </>
          ) : null}
        </p>
        <p className="product__meta">{p.category.sub}</p>
      </div>

      {p.status === "saved" ? (
        <div className="product__decide">
          <button type="button" className="btn btn--buy" disabled={!!busy} onClick={() => void patch("status", { status: "purchased" })}>
            샀어요
          </button>
          <button type="button" className="btn btn--drop" disabled={!!busy} onClick={() => void patch("status", { status: "dropped" })}>
            포기했어요
          </button>
        </div>
      ) : (
        <div className={"product__status product__status--" + p.status}>
          <span>{p.status === "purchased" ? "샀어요" : "포기했어요"}</span>
          <button type="button" className="text-btn" disabled={!!busy} onClick={() => void patch("status", { status: "saved" })}>
            되돌리기
          </button>
        </div>
      )}

      {editing ? (
        <div className="product__end-edit">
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
          <div className="product__end-actions">
            <button
              type="button"
              className="btn btn--small btn--primary"
              disabled={!!busy || !endsOn}
              onClick={() => void patch("end", { discountEndsOn: endsOn }).then((ok) => ok && setEditing(false))}
            >
              저장
            </button>
            {p.discount.endsAt ? (
              <button
                type="button"
                className="text-btn"
                disabled={!!busy}
                onClick={() => void patch("end", { discountEndsOn: null }).then((ok) => ok && setEditing(false))}
              >
                미정으로
              </button>
            ) : null}
            <button type="button" className="text-btn" onClick={() => setEditing(false)}>
              취소
            </button>
          </div>
        </div>
      ) : null}

      <div className="product__tools">
        <button
          type="button"
          className={"tool-btn" + (isScreenshot ? " tool-btn--dim" : "")}
          aria-disabled={isScreenshot || undefined}
          disabled={!!busy}
          onClick={() => {
            // CARD-4: 스크린샷 상품은 모델을 부르지 않고 안내만
            if (isScreenshot) onMessage(SCREENSHOT_REFRESH_HINT);
            else void patch("refresh", { refreshDiscount: true });
          }}
        >
          <RefreshIcon size={16} />
          {busy === "refresh" ? "확인 중…" : "할인 새로고침"}
        </button>
        {canSetEnd ? (
          <button
            type="button"
            className="tool-btn"
            disabled={!!busy}
            aria-expanded={editing}
            onClick={() => {
              setEndsOn(p.discount.endsAt ? toKstYmd(p.discount.endsAt) : todayKst());
              setEditing((v) => !v);
            }}
          >
            <CalendarIcon size={16} />
            {p.discount.endsAt ? "종료일 수정" : "종료일 입력"}
          </button>
        ) : null}
        <button
          type="button"
          className="tool-btn tool-btn--danger"
          disabled={!!busy}
          aria-label={`${p.name} 삭제`}
          onClick={() => void run("delete", async () => onDeleted(await deleteProduct(p.id)))}
        >
          <TrashIcon size={16} />
          삭제
        </button>
      </div>
    </article>
  );
}
