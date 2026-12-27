"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import type { CardAction } from "@/domain/event";
import type { Product } from "@/domain/product";
import { fetchCards, patchProduct } from "@/lib/clientApi";
import { currentPrice, won } from "@/lib/productView";
import { track } from "@/lib/track";
import { StarIcon } from "./icons";
import { CategoryIcon } from "./CategoryArt";
import { CardSkeleton } from "./SavedSkeleton";
import { useToast } from "./Toast";

/**
 * SPEC §8.7 정리 카드(이전 b/cards/CardsView 이식). CLN-1 대상·정렬은 서버(GET /api/cards)가 정한다(무조건 살 것 먼저).
 * CLN-2: 3장 겹침, 100px 넘게 끌면 결정(오른쪽 = 샀어요, 왼쪽 = 포기했어요), 버튼, ←/→ 키, 스탬프, 5초 되돌리기,
 * 진행률, "할인 종료까지 N시간 M분"(30초마다), 할인율, "상품 페이지 열기", 빈 상태.
 */

type Dir = "left" | "right";
/** 이만큼(px) 넘게 끌면 결정. */
export const SWIPE_THRESHOLD = 100;
const STATUS: Record<Dir, "purchased" | "dropped"> = { right: "purchased", left: "dropped" };
const FLY_MS = 220;
const UNDO_MS = 5000;
const TICK_MS = 30_000;

/** LOG-6 사용 지표: 정리 카드에서 정했거나 되돌렸다. */
const act = (p: Product, action: CardAction) => track({ name: "card_action", props: { action, view: "cards", productId: p.id } });

/** 목적격 조사. 한글로 끝나면 받침에 따라 을/를, 그 밖(영문·숫자)은 "을". */
export function eulReul(word: string): string {
  const code = word.charCodeAt(word.length - 1) - 0xac00;
  if (code < 0 || code > 11171) return "을";
  return code % 28 ? "을" : "를";
}

/** "할인 종료까지 3시간 12분" */
export function timeLeftText(endsAt: string, now: number): string {
  const ms = Date.parse(endsAt) - now;
  if (ms <= 0) return "할인이 끝났어요";
  const h = Math.floor(ms / 3_600_000);
  const m = Math.floor((ms % 3_600_000) / 60_000);
  return `할인 종료까지 ${h > 0 ? `${h}시간 ` : ""}${m}분`;
}

/** 할인율(%). 정가가 없거나 할인이 아니면 null. */
export function discountRate(p: Product): number | null {
  const price = currentPrice(p);
  if (!p.originalPrice || p.originalPrice <= price) return null;
  return Math.round((1 - price / p.originalPrice) * 100);
}

export function CardsView() {
  const { show } = useToast();
  const [cards, setCards] = useState<Product[]>([]);
  const [total, setTotal] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [dx, setDx] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [leaving, setLeaving] = useState<Dir | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const startX = useRef<number | null>(null);

  useEffect(() => {
    let alive = true;
    fetchCards()
      .then((list) => {
        if (!alive) return;
        setCards(list);
        setTotal(list.length);
      })
      .catch((e: unknown) => alive && setLoadError(e instanceof Error ? e.message : "정리 카드를 불러오지 못했어요."))
      .finally(() => alive && setLoaded(true));
    const t = setInterval(() => setNow(Date.now()), TICK_MS);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, []);

  const top = cards[0];

  const undo = useCallback(
    async (p: Product) => {
      act(p, "undo");
      try {
        await patchProduct(p.id, { status: "saved" });
        setCards((c) => [p, ...c.filter((x) => x.id !== p.id)]);
        show({ text: "되돌렸어요" });
      } catch (e) {
        show({ text: e instanceof Error ? e.message : "되돌리지 못했어요.", error: true });
      }
    },
    [show],
  );

  const decide = useCallback(
    (dir: Dir) => {
      if (!top || leaving) return;
      act(top, STATUS[dir]);
      setLeaving(dir);
      // 날아가는 애니메이션이 끝난 뒤 저장
      setTimeout(async () => {
        try {
          await patchProduct(top.id, { status: STATUS[dir] });
          setCards((c) => c.filter((x) => x.id !== top.id));
          show({
            text: `'${top.name}'${eulReul(top.name)} ${dir === "right" ? "샀어요" : "포기했어요"}.`,
            action: { label: "되돌리기", onClick: () => void undo(top) },
            ms: UNDO_MS,
          });
        } catch (e) {
          show({ text: e instanceof Error ? e.message : "잠시 후 다시 시도해 주세요.", error: true });
        } finally {
          setLeaving(null);
          setDx(0);
        }
      }, FLY_MS);
    },
    [top, leaving, show, undo],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
      const el = e.target as HTMLElement | null;
      if (el && (el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName))) return;
      if (e.key === "ArrowRight") decide("right");
      if (e.key === "ArrowLeft") decide("left");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [decide]);

  const offset = leaving ? (leaving === "right" ? 1 : -1) * 700 : dx;
  const stamp = Math.min(Math.abs(dx) / SWIPE_THRESHOLD, 1);
  const done = Math.max(total - cards.length, 0);

  return (
    <div className="page page--narrow">
      <div className="page__head">
        <h1 className="page__title">정리</h1>
      </div>
      <p className="deck__desc">
        할인이 24시간 안에 끝나는 저장 상품이에요. 오른쪽으로 밀면 <b className="t-buy">샀어요</b>, 왼쪽으로 밀면{" "}
        <b className="t-drop">포기했어요</b>.
      </p>

      {total > 0 && (
        <div className="progress" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={done} aria-label="정리한 카드">
          <div className="progress__track">
            <div className="progress__bar" style={{ width: `${(done / total) * 100}%` }} />
          </div>
          <span className="progress__text">
            {done} / {total}
          </span>
        </div>
      )}

      <div className="deck">
        {cards
          .slice(0, 3)
          .reverse()
          .map((p) => {
            const depth = cards.indexOf(p);
            const isTop = depth === 0;
            const rate = discountRate(p);
            return (
              <article
                key={p.id}
                className={"swipe-card" + (isTop ? " swipe-card--top" : "")}
                style={
                  isTop
                    ? { transform: `translateX(${offset}px) rotate(${offset / 18}deg)`, transition: dragging ? "none" : undefined }
                    : { transform: `translateY(${depth * 12}px) scale(${1 - depth * 0.04})` }
                }
                onPointerDown={
                  isTop
                    ? (e) => {
                        if (leaving) return;
                        e.currentTarget.setPointerCapture(e.pointerId);
                        startX.current = e.clientX;
                        setDragging(true);
                      }
                    : undefined
                }
                onPointerMove={isTop ? (e) => startX.current !== null && setDx(e.clientX - startX.current) : undefined}
                onPointerUp={
                  isTop
                    ? () => {
                        startX.current = null;
                        setDragging(false);
                        if (Math.abs(dx) > SWIPE_THRESHOLD) decide(dx > 0 ? "right" : "left");
                        else setDx(0);
                      }
                    : undefined
                }
                onPointerCancel={
                  isTop
                    ? () => {
                        startX.current = null;
                        setDragging(false);
                        setDx(0);
                      }
                    : undefined
                }
                aria-hidden={!isTop}
                aria-label={isTop ? p.name : undefined}
              >
                <div className="swipe-card__photo">
                  {p.imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img className="swipe-card__img" src={p.imageUrl} alt="" draggable={false} referrerPolicy="no-referrer" />
                  ) : (
                    <span
                      className="swipe-card__img product__placeholder"
                     
                    >
                      <CategoryIcon main={p.category.main} size={56} />
                    </span>
                  )}
                  <span className="swipe-card__time">{p.discount.endsAt ? timeLeftText(p.discount.endsAt, now) : ""}</span>
                  {p.mustBuy ? (
                    <span className="swipe-card__star" aria-label="무조건 살 것">
                      <StarIcon filled size={20} />
                    </span>
                  ) : null}
                  {isTop && (
                    <>
                      <span className="stamp stamp--buy" style={{ opacity: dx > 0 ? stamp : 0 }} aria-hidden="true">
                        샀어요
                      </span>
                      <span className="stamp stamp--drop" style={{ opacity: dx < 0 ? stamp : 0 }} aria-hidden="true">
                        포기했어요
                      </span>
                    </>
                  )}
                </div>
                <div className="swipe-card__body">
                  {p.brand ? <p className="product__brand">{p.brand}</p> : null}
                  <h2 className="swipe-card__name">{p.name}</h2>
                  <p className="product__price">
                    {won(currentPrice(p))}
                    {p.originalPrice && rate !== null ? <span className="product__orig">{won(p.originalPrice)}</span> : null}
                    {rate !== null ? <span className="swipe-card__rate">{rate}%</span> : null}
                  </p>
                  <p className="product__meta">
                    {p.category.main} · {p.category.sub}
                  </p>
                </div>
              </article>
            );
          })}

        {!loaded && <CardSkeleton />}

        {loaded && !top && (
          <div className="deck__empty">
            <p>
              {loadError
                ? loadError
                : total > 0
                  ? "모두 정리했어요!"
                  : "24시간 안에 할인이 끝나는 저장 상품이 없어요."}
            </p>
            <Link className="btn btn--primary" href="/saved">
              저장함 보러 가기
            </Link>
          </div>
        )}
      </div>

      {top && (
        <div className="swipe-actions">
          <button type="button" className="btn btn--drop" disabled={!!leaving} onClick={() => decide("left")} aria-keyshortcuts="ArrowLeft">
            ← 포기했어요
          </button>
          <button type="button" className="btn btn--buy" disabled={!!leaving} onClick={() => decide("right")} aria-keyshortcuts="ArrowRight">
            샀어요 →
          </button>
        </div>
      )}
      {top?.url && (
        <p className="swipe-link">
          <a
            className="text-btn"
            href={top.url}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => track({ name: "shop_opened", props: { from: "cards", productId: top.id } })}
          >
            상품 페이지 열기
          </a>
        </p>
      )}
    </div>
  );
}
