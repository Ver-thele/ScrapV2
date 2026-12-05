"use client";

import { useEffect, useMemo, useState } from "react";
import type { MustBuyAlert, Recommendation, ScheduleAlert } from "@/domain/alert";
import type { Product } from "@/domain/product";
import { splitScheduleAlerts } from "@/lib/alerts";
import { addTrigger, deleteTrigger, dismissAlert, setTriggerDismissed } from "@/lib/clientApi";
import { formatKst } from "@/lib/kst";
import { categoryColor, currentPrice, won } from "@/lib/productView";
import { NOTIFY_DAYS_BEFORE, parseEvent, previewText } from "@/lib/schedule";
import { useAlerts } from "./AlertsProvider";
import { CalendarIcon, HangerIcon, StarIcon } from "./icons";
import { AlertsSkeleton } from "./SavedSkeleton";
import { useToast } from "./Toast";

/**
 * SPEC §8.6 알림 화면(이전 b/alerts/AlertsView 이식 + 무조건 살 것).
 * NOTI-1 순서: 무조건 살 것 → 지금 볼 일정 알림 → 일정 입력칸 → 예정된 알림 → 확인한 알림.
 * 데이터는 AlertsProvider(GET /api/alerts 한 번)에서 받는다. 바꾸면 화면에서 먼저 반영하고(낙관적),
 * clientApi가 띄운 변경 이벤트로 다시 받아 맞춘다(NOTI-3).
 */
export function AlertsView() {
  const { data, loaded, error } = useAlerts();
  const { show } = useToast();

  // 낙관적 반영: 서버 응답이 새로 오면 비운다
  const [hiddenKeys, setHiddenKeys] = useState<ReadonlySet<string>>(new Set());
  const [triggerPatch, setTriggerPatch] = useState<ReadonlyMap<string, "dismissed" | "undismissed" | "deleted">>(new Map());
  useEffect(() => {
    setHiddenKeys(new Set());
    setTriggerPatch(new Map());
  }, [data]);

  const fail = (e: unknown) => show({ text: e instanceof Error ? e.message : "잠시 후 다시 시도해 주세요.", error: true });

  const mustBuyActive = (data?.mustBuy.active ?? []).filter((a) => !hiddenKeys.has(a.key));
  const waiting = data?.mustBuy.waiting ?? [];
  const schedule = useMemo(
    () =>
      (data?.schedule ?? []).flatMap((a) => {
        const p = triggerPatch.get(a.trigger.id);
        if (p === "deleted") return [];
        if (p) return [{ ...a, trigger: { ...a.trigger, dismissed: p === "dismissed" } }];
        return [a];
      }),
    [data, triggerPatch],
  );
  const { now, later, seen } = splitScheduleAlerts(schedule);

  async function onDismissMustBuy(a: MustBuyAlert) {
    setHiddenKeys((s) => new Set(s).add(a.key));
    try {
      await dismissAlert(a.key);
    } catch (e) {
      setHiddenKeys((s) => {
        const next = new Set(s);
        next.delete(a.key);
        return next;
      });
      fail(e);
    }
  }

  async function onTrigger(a: ScheduleAlert, action: "dismissed" | "undismissed" | "deleted") {
    if (action === "deleted" && !window.confirm(`'${a.trigger.title}' 일정을 지울까요?`)) return;
    setTriggerPatch((m) => new Map(m).set(a.trigger.id, action));
    try {
      if (action === "deleted") await deleteTrigger(a.trigger.id);
      else await setTriggerDismissed(a.trigger.id, action === "dismissed");
    } catch (e) {
      setTriggerPatch((m) => {
        const next = new Map(m);
        next.delete(a.trigger.id);
        return next;
      });
      fail(e);
    }
  }

  const nothing = loaded && data && mustBuyActive.length === 0 && waiting.length === 0 && schedule.length === 0;

  return (
    <div className="page page--narrow">
      <h1 className="page__title">알림</h1>
      {loaded && !data && error ? <p className="alerts__error" role="alert">{error}</p> : null}
      {!loaded ? <AlertsSkeleton /> : null}

      {(mustBuyActive.length > 0 || waiting.length > 0) && (
        <section className="alerts__section" aria-labelledby="mb-title">
          <h2 id="mb-title" className="section-title">
            <span className="section-title__star">
              <StarIcon filled size={18} />
            </span>
            무조건 살 것
          </h2>
          {mustBuyActive.length > 0 ? (
            <ul className="mb-list">
              {mustBuyActive.map((a) => (
                <MustBuyRow key={a.key} alert={a} onDismiss={() => void onDismissMustBuy(a)} />
              ))}
            </ul>
          ) : (
            <p className="alerts__hint">지금은 할인 소식이 없어요.</p>
          )}
          {waiting.length > 0 && (
            <details className="mb-waiting">
              <summary>할인 소식을 기다리는 중 {waiting.length}개</summary>
              <ul className="mb-waiting__list">
                {waiting.map((p) => (
                  <li key={p.id} className="mb-waiting__item">
                    <Thumb product={p} size="sm" />
                    <span className="mb-waiting__name">{p.name}</span>
                    <span className="mb-waiting__price">{won(currentPrice(p))}</span>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </section>
      )}

      {now.length > 0 && (
        <section className="alerts__section" aria-labelledby="now-title">
          <h2 id="now-title" className="section-title">지금 볼 일정 알림</h2>
          {now.map((a) => (
            <ScheduleCard
              key={a.trigger.id}
              alert={a}
              onDismiss={() => void onTrigger(a, "dismissed")}
              onRemove={() => void onTrigger(a, "deleted")}
            />
          ))}
        </section>
      )}

      <TriggerForm onError={fail} />

      {nothing ? (
        <section className="card empty">
          <p className="empty__text">아직 볼 알림이 없어요. 위에 일정을 적어 두면 {NOTIFY_DAYS_BEFORE}일 전부터 어울리는 옷을 골라 드릴게요.</p>
        </section>
      ) : null}

      {later.length > 0 && (
        <section className="alerts__section" aria-labelledby="later-title">
          <h2 id="later-title" className="section-title">예정된 알림</h2>
          <ul className="line-list">
            {later.map((a) => (
              <li key={a.trigger.id} className="line-list__item">
                <div className="line-list__text">
                  <p className="line-list__title">
                    {formatKst(a.trigger.date)} {a.trigger.title}
                  </p>
                  <p className="line-list__meta">
                    {formatKst(a.trigger.notifyOn)}에 알려 드릴게요 · 지금 기준 맞는 상품 {a.items.length}개
                  </p>
                </div>
                <button type="button" className="text-btn" onClick={() => void onTrigger(a, "deleted")}>
                  삭제
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {seen.length > 0 && (
        <section className="alerts__section" aria-labelledby="seen-title">
          <h2 id="seen-title" className="section-title">확인한 알림</h2>
          <ul className="line-list">
            {seen.map((a) => (
              <li key={a.trigger.id} className="line-list__item">
                <div className="line-list__text">
                  <p className="line-list__title">{a.headline}</p>
                  <p className="line-list__meta">맞는 상품 {a.items.length}개</p>
                </div>
                <span className="line-list__actions">
                  <button type="button" className="text-btn" onClick={() => void onTrigger(a, "undismissed")}>
                    다시 보기
                  </button>
                  <button type="button" className="text-btn" onClick={() => void onTrigger(a, "deleted")}>
                    삭제
                  </button>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function Thumb({ product: p, size }: { product: Product; size: "sm" | "md" }) {
  return (
    <span className={`thumb thumb--${size}`}>
      {p.imageUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img className="thumb__img" src={p.imageUrl} alt="" loading="lazy" referrerPolicy="no-referrer" />
      ) : (
        <span className="thumb__img product__placeholder" style={{ "--cat": categoryColor(p.category.main) } as React.CSSProperties}>
          <HangerIcon size={size === "sm" ? 18 : 24} />
        </span>
      )}
    </span>
  );
}

/** 링크 상품이면 원래 페이지를 새 탭으로(CARD-1과 같다). */
function ProductLink({ product: p, className, children }: { product: Product; className: string; children: React.ReactNode }) {
  return p.url ? (
    <a className={className} href={p.url} target="_blank" rel="noopener noreferrer">
      {children}
    </a>
  ) : (
    <div className={className}>{children}</div>
  );
}

function MustBuyRow({ alert: a, onDismiss }: { alert: MustBuyAlert; onDismiss: () => void }) {
  const p = a.product;
  return (
    <li className="mb-item">
      <ProductLink product={p} className="mb-item__link">
        <Thumb product={p} size="md" />
        <span className="mb-item__body">
          {p.brand ? <span className="mb-item__brand">{p.brand}</span> : null}
          <span className="mb-item__name">{p.name}</span>
          <span className="mb-item__price">{won(currentPrice(p))}</span>
          <span className={"mb-item__reason" + (a.reason === "a" ? " mb-item__reason--urgent" : "")}>{a.text}</span>
        </span>
      </ProductLink>
      <button type="button" className="btn btn--small" onClick={onDismiss}>
        확인
      </button>
    </li>
  );
}

function ScheduleCard({ alert: a, onDismiss, onRemove }: { alert: ScheduleAlert; onDismiss: () => void; onRemove: () => void }) {
  return (
    <article className="card sched">
      <div className="sched__head">
        <div>
          <p className="sched__title">{a.headline}</p>
          <p className="sched__sub">
            {a.items.length
              ? `사기 좋은 저장 상품 ${a.items.length}개를 골라 봤어요`
              : "이 일정에 맞는 저장 상품이 아직 없어요. 상품을 더 담아 보세요."}
          </p>
        </div>
        <div className="sched__actions">
          <button type="button" className="btn btn--small btn--primary" onClick={onDismiss}>
            확인
          </button>
          <button type="button" className="text-btn" onClick={onRemove}>
            일정 삭제
          </button>
        </div>
      </div>
      {a.items.length > 0 && (
        <ul className="reco-row">
          {a.items.map((r) => (
            <RecoItem key={r.product.id} rec={r} />
          ))}
        </ul>
      )}
    </article>
  );
}

function RecoItem({ rec: { product: p, reasons } }: { rec: Recommendation }) {
  return (
    <li className="reco">
      <ProductLink product={p} className="reco__link">
        <Thumb product={p} size="md" />
        <span className="reco__body">
          {p.brand ? <span className="reco__brand">{p.brand}</span> : null}
          <span className="reco__name">{p.name}</span>
          <span className="reco__price">{won(currentPrice(p))}</span>
          <span className="reasons">
            {reasons.map((r) => (
              <span key={r} className={"reason" + (r.includes("할인") || r === "무조건 살 것" ? " reason--hot" : "")}>
                {r}
              </span>
            ))}
          </span>
        </span>
      </ProductLink>
    </li>
  );
}

/** SCH-1·SCH-2 일정 입력칸과 미리보기. 저장은 서버가 같은 규칙으로 다시 계산한다. */
function TriggerForm({ onError }: { onError: (e: unknown) => void }) {
  const [text, setText] = useState("");
  const [date, setDate] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const parsed = useMemo(() => (text.trim() ? parseEvent(text) : null), [text]);
  const preview = parsed ? previewText(parsed, date || parsed.date) : null;

  async function submit() {
    if (busy || !text.trim()) return;
    setBusy(true);
    setError("");
    try {
      await addTrigger(text, date || undefined);
      setText("");
      setDate("");
    } catch (e) {
      // 날짜를 못 읽은 경우 등은 입력칸 아래에 그대로 보여 준다
      if (e instanceof Error) setError(e.message);
      else onError(e);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="alerts__section" aria-labelledby="form-title">
      <h2 id="form-title" className="section-title">일정 추가</h2>
      <form
        className="card trigger-form"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <p className="trigger-form__desc">일정을 적어 두면 {NOTIFY_DAYS_BEFORE}일 전부터 그날 입기 좋은 저장 상품을 골라 드려요.</p>
        <div className="trigger-form__row">
          <input
            className="trigger-form__input"
            value={text}
            maxLength={100}
            placeholder="예: 다음주 수요일 결혼식"
            aria-label="일정"
            aria-describedby="trigger-preview"
            onChange={(e) => {
              setText(e.target.value);
              setError("");
            }}
          />
          <label className="trigger-form__date">
            <CalendarIcon size={18} />
            <input
              className="date-input"
              type="date"
              value={date}
              aria-label="날짜 직접 고르기(선택)"
              onChange={(e) => {
                setDate(e.target.value);
                setError("");
              }}
            />
          </label>
          <button className="btn btn--primary" disabled={busy || !text.trim()}>
            추가
          </button>
        </div>
        <p id="trigger-preview" className="trigger-form__preview" aria-live="polite">
          {parsed
            ? (preview ?? "날짜를 못 찾았어요. '다음주 수요일', '12월 20일'처럼 적거나 날짜를 골라 주세요.")
            : null}
        </p>
        {error ? (
          <p className="trigger-form__error" role="alert">
            {error}
          </p>
        ) : null}
      </form>
    </section>
  );
}
