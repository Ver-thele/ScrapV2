"use client";

import { useState } from "react";
import type { CardAction } from "@/domain/event";
import type { Product, ProductPatch } from "@/domain/product";
import { deleteProduct, patchProduct } from "@/lib/clientApi";
import { currentPrice, discountBadge, discountPercent, won } from "@/lib/productView";
import { track } from "@/lib/track";
import { CategoryIcon } from "./CategoryArt";
import { MoreIcon, StarIcon } from "./icons";
import { ProductMenuSheet, type CardBusy } from "./ProductMenuSheet";

/** 서버 SCREENSHOT_REFRESH_MESSAGE와 같은 문장(CARD-4). 클라이언트 번들에 서버 코드를 넣지 않으려고 따로 둔다. */
export const SCREENSHOT_REFRESH_HINT = "링크로 담은 상품만 할인을 다시 확인할 수 있어요";

/**
 * SPEC §8.2 상품 카드(M7 쇼핑앱형). CARD-1 사진·브랜드·이름·할인율·가격, CARD-2 사진 위 할인 배지, CARD-3 결정,
 * CARD-6 사진 오른쪽 위 무조건 살 것 토글(MB-1·MB-2)과 ⋯ 메뉴. ⋯ 메뉴(ProductMenuSheet)에 CARD-4 할인 다시 확인,
 * CARD-5 종료일, 삭제(TR-1: 확인창 없이 휴지통으로, 5초 되돌리기는 onDeleted를 받는 화면이 맡는다).
 */
export function ProductCard(props: {
  product: Product;
  highlight?: boolean;
  onChanged: (p: Product) => void;
  onDeleted: (p: Product) => void;
  onMessage: (text: string) => void;
}) {
  const { product: p, highlight, onChanged, onDeleted, onMessage } = props;
  const [busy, setBusy] = useState<CardBusy>(null);
  const [menu, setMenu] = useState(false);

  const badge = discountBadge(p);
  const pct = discountPercent(p);
  const isScreenshot = p.source === "screenshot" || !p.url;

  /** 성공하면 true. 실패 문장은 토스트로 보여 준다. */
  async function run(kind: NonNullable<CardBusy>, fn: () => Promise<void>): Promise<boolean> {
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
  const patch = (kind: NonNullable<CardBusy>, body: ProductPatch) =>
    run(kind, async () => onChanged(await patchProduct(p.id, body)));
  /** LOG-6 사용 지표: 상품 카드 버튼을 눌렀다. */
  const act = (action: CardAction) => track({ name: "card_action", props: { action, view: "saved", productId: p.id } });

  const photo = (
    <>
      {p.imageUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img className="product__img" src={p.imageUrl} alt="" loading="lazy" referrerPolicy="no-referrer" />
      ) : (
        <span className="product__placeholder">
          <CategoryIcon main={p.category.main} size={36} />
        </span>
      )}
      {badge ? <span className={"product__badge" + (badge.urgent ? " product__badge--urgent" : "")}>{badge.text}</span> : null}
    </>
  );

  // 링크 안에 들어가므로 블록 요소(h3·p) 대신 span으로 그린다(<a> 안 <p>·<h3>는 HTML에서 어색하다)
  const info = (
    <>
      <span className="product__brand">{p.brand ?? ""}</span>
      <span className="product__name">{p.name}</span>
      <span className="product__price">
        {pct !== null ? (
          <span className="product__pct">
            <span className="visually-hidden">할인율 </span>
            {pct}%
          </span>
        ) : null}
        <strong>{won(currentPrice(p))}</strong>
        {pct !== null && p.originalPrice ? (
          <>
            <span className="visually-hidden">정가</span>
            <s className="product__orig">{won(p.originalPrice)}</s>
          </>
        ) : null}
      </span>
    </>
  );

  return (
    <article
      className={"product" + (p.status !== "saved" ? " product--done" : "") + (highlight ? " is-highlight" : "")}
      aria-label={p.name}
    >
      <div className="product__top">
        {p.url ? (
          <a
            className="product__photo"
            href={p.url}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`${p.name} 상품 페이지 새 탭으로 열기`}
            onClick={() => track({ name: "shop_opened", props: { from: "photo", productId: p.id } })}
          >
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
          aria-label="무조건 살 것"
          disabled={!!busy}
          onClick={() => {
            act(p.mustBuy ? "must_buy_off" : "must_buy_on");
            void patch("star", { mustBuy: !p.mustBuy });
          }}
        >
          <StarIcon size={20} filled={p.mustBuy} />
        </button>
      </div>

      <div className="product__body">
        {/* CARD-1: 링크 상품은 브랜드·이름·가격도 원래 페이지를 새 탭으로 연다. ⋯ 버튼은 링크 안에 넣을 수 없어 형제로 두고 위치만 겹친다 */}
        {p.url ? (
          <a
            className="product__info"
            href={p.url}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => track({ name: "shop_opened", props: { from: "info", productId: p.id } })}
          >
            {info}
            <span className="visually-hidden"> 쇼핑몰에서 보기(새 탭)</span>
          </a>
        ) : (
          <div className="product__info">{info}</div>
        )}
        <button
          type="button"
          className="product__more"
          aria-label={`${p.name} 메뉴`}
          aria-haspopup="dialog"
          onClick={() => {
            act("menu");
            setMenu(true);
          }}
        >
          <MoreIcon size={18} />
        </button>
      </div>

      {p.status === "saved" ? (
        <div className="product__decide">
          <button type="button" className="btn btn--buy" disabled={!!busy} onClick={() => {
              act("purchased");
              void patch("status", { status: "purchased" });
            }}>
            샀어요
          </button>
          <button type="button" className="btn btn--drop" disabled={!!busy} onClick={() => {
              act("dropped");
              void patch("status", { status: "dropped" });
            }}>
            포기했어요
          </button>
        </div>
      ) : (
        <div className={"product__status product__status--" + p.status}>
          <span>{p.status === "purchased" ? "샀어요" : "포기했어요"}</span>
          <button type="button" className="text-btn" disabled={!!busy} onClick={() => {
              act("undo");
              void patch("status", { status: "saved" });
            }}>
            되돌리기
          </button>
        </div>
      )}

      {menu ? (
        <ProductMenuSheet
          product={p}
          open={menu}
          busy={busy}
          onClose={() => setMenu(false)}
          onRefresh={() => {
            act("refresh");
            // CARD-4: 스크린샷 상품은 모델을 부르지 않고 안내만
            if (isScreenshot) onMessage(SCREENSHOT_REFRESH_HINT);
            else void patch("refresh", { refreshDiscount: true }).then((ok) => ok && setMenu(false));
          }}
          onSaveEnd={(endsOn) => {
            act("set_end");
            return patch("end", { discountEndsOn: endsOn });
          }}
          onSaveLink={async (url) => {
            act("set_link");
            // CARD-7: 성공하면 카드가 링크 상품으로 바뀐다(사진·이름을 누르면 쇼핑몰이 열린다)
            const ok = await patch("link", { url });
            if (ok) onMessage(isScreenshot ? "링크를 넣었어요" : "링크를 바꿨어요");
            return ok;
          }}
          onDelete={() => {
            act("delete");
            setMenu(false);
            void run("delete", async () => onDeleted(await deleteProduct(p.id)));
          }}
        />
      ) : null}
    </article>
  );
}
