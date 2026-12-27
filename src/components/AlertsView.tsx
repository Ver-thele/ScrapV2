"use client";

import { useEffect, useMemo, useState } from "react";
import type { MustBuyAlert, Recommendation, ScheduleAlert } from "@/domain/alert";
import type { Product } from "@/domain/product";
import { splitScheduleAlerts } from "@/lib/alerts";
import { addTrigger, deleteTrigger, dismissAlert, setTriggerDate, setTriggerDismissed } from "@/lib/clientApi";
import { formatKst, todayKst } from "@/lib/kst";
import { currentPrice, won } from "@/lib/productView";
import { NO_DATE_MESSAGE, NOTIFY_DAYS_BEFORE, savedText } from "@/lib/schedule";
import { track } from "@/lib/track";
import { useAlerts } from "./AlertsProvider";
import { CalendarIcon, StarIcon } from "./icons";
import { CategoryIcon } from "./CategoryArt";
import { AlertsSkeleton } from "./SavedSkeleton";
import { useToast } from "./Toast";

/**
 * SPEC §8.6 '뭐 사지?' 화면(이전 b/alerts/AlertsView 이식 + 무조건 살 것 + MVP 일정 해석).
 * NOTI-1 순서: 일정 입력칸 → 지금 볼 일정 → 무조건 살 것 → 예정된 일정 → 확인한 일정.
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
      <h1 className="page__title">뭐 사지?</h1>
      {loaded && !data && error ? <p className="alerts__error" role="alert">{error}</p> : null}
      {!loaded ? <AlertsSkeleton /> : null}

      <TriggerForm onError={fail} />

      {nothing ? (
        <section className="card empty">
          <p className="empty__text">아직 볼 게 없어요. 일정을 적으면 {NOTIFY_DAYS_BEFORE}일 전부터 맞는 상품을 골라 드려요.</p>
        </section>
      ) : null}

      {now.length > 0 && (
        <section className="alerts__section" aria-labelledby="now-title">
          <h2 id="now-title" className="section-title">지금 볼 일정</h2>
          {now.map((a) => (
            <ScheduleCard
              key={a.trigger.id}
              alert={a}
              onDismiss={() => void onTrigger(a, "dismissed")}
              onRemove={() => void onTrigger(a, "deleted")}
              onError={fail}
            />
          ))}
        </section>
      )}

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

      {later.length > 0 && (
        <section className="alerts__section" aria-labelledby="later-title">
          <h2 id="later-title" className="section-title">예정된 일정</h2>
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
                <span className="line-list__actions">
                  <DateFix trigger={a.trigger} onError={fail} />
                  <button type="button" className="text-btn" onClick={() => void onTrigger(a, "deleted")}>
                    삭제
                  </button>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {seen.length > 0 && (
        <section className="alerts__section" aria-labelledby="seen-title">
          <h2 id="seen-title" className="section-title">확인한 일정</h2>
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
        <span className="thumb__img product__placeholder">
          <CategoryIcon main={p.category.main} size={size === "sm" ? 18 : 24} />
        </span>
      )}
    </span>
  );
}

/** 링크 상품이면 원래 페이지를 새 탭으로(CARD-1과 같다). 누르면 LOG-5 shop_opened를 남긴다. */
function ProductLink({ product: p, className, children }: { product: Product; className: string; children: React.ReactNode }) {
  return p.url ? (
    <a
      className={className}
      href={p.url}
      target="_blank"
      rel="noopener noreferrer"
      onClick={() => track({ name: "shop_opened", props: { from: "alerts", productId: p.id } })}
    >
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

function ScheduleCard({
  alert: a,
  onDismiss,
  onRemove,
  onError,
}: {
  alert: ScheduleAlert;
  onDismiss: () => void;
  onRemove: () => void;
  onError: (e: unknown) => void;
}) {
  return (
    <article className="card sched">
      <div className="sched__head">
        <div>
          <p className="sched__title">{a.headline}</p>
          <p className="sched__sub">
            {a.items.length
              ? `저장한 상품 중 ${a.items.length}개가 맞아요`
              : "이 일정에 맞는 상품이 아직 없어요."}
          </p>
        </div>
        <div className="sched__actions">
          <button type="button" className="btn btn--small btn--primary" onClick={onDismiss}>
            확인
          </button>
          <DateFix trigger={a.trigger} onError={onError} />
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

/** SCH-5 날짜 고치기: 누르면 날짜 칸이 열리고, 고르면 바로 저장한다. */
function DateFix({ trigger, onError }: { trigger: ScheduleAlert["trigger"]; onError: (e: unknown) => void }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  if (!open) {
    return (
      <button type="button" className="text-btn" onClick={() => setOpen(true)}>
        날짜 고치기
      </button>
    );
  }
  return (
    <span className="date-fix">
      <input
        className="date-input"
        type="date"
        defaultValue={trigger.date}
        min={todayKst()}
        disabled={busy}
        aria-label={`'${trigger.title}' 날짜`}
        autoFocus
        onChange={async (e) => {
          const v = e.target.value;
          if (!v || v === trigger.date) return;
          setBusy(true);
          try {
            await setTriggerDate(trigger.id, v);
            setOpen(false);
          } catch (err) {
            onError(err);
          } finally {
            setBusy(false);
          }
        }}
      />
      <button type="button" className="text-btn" onClick={() => setOpen(false)}>
        닫기
      </button>
    </span>
  );
}

/**
 * SCH-1·SCH-2 일정 입력칸. [추가]를 누르면 서버가 문장을 읽어(Haiku, 예비 규칙) 날짜·필요한 상품을 정해 저장하고,
 * "12월 9일 (수) 결혼식으로 저장했어요"를 보여 준다. 날짜를 못 읽으면 날짜 고르는 칸을 연다.
 */
function TriggerForm({ onError }: { onError: (e: unknown) => void }) {
  const [text, setText] = useState("");
  const [date, setDate] = useState("");
  const [needDate, setNeedDate] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");

  async function submit() {
    if (busy || !text.trim()) return;
    if (needDate && !date) {
      setError("날짜를 골라 주세요.");
      return;
    }
    setBusy(true);
    setError("");
    setSaved("");
    try {
      const t = await addTrigger(text, needDate ? date : undefined);
      setSaved(savedText(t.title, t.date));
      setText("");
      setDate("");
      setNeedDate(false);
    } catch (e) {
      if (!(e instanceof Error)) return onError(e);
      if (e.message === NO_DATE_MESSAGE) {
        setNeedDate(true);
        setError("날짜를 못 찾았어요. 언제인지 골라 주세요.");
      } else setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="alerts__section" aria-labelledby="form-title">
      <h2 id="form-title" className="section-title">어떤 일정이 있나요?</h2>
      <form
        className="card trigger-form"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <p className="trigger-form__desc">
          {NOTIFY_DAYS_BEFORE}일 전부터 저장한 상품 중 맞는 걸 골라 드려요.
        </p>
        <div className="trigger-form__row">
          <input
            className="trigger-form__input"
            value={text}
            maxLength={100}
            placeholder="예: 다음주 수요일 결혼식"
            aria-label="일정"
            aria-describedby="trigger-status"
            onChange={(e) => {
              setText(e.target.value);
              setError("");
              setSaved("");
            }}
          />
          {needDate ? (
            <label className="trigger-form__date">
              <CalendarIcon size={18} />
              <input
                className="date-input"
                type="date"
                value={date}
                min={todayKst()}
                aria-label="날짜 고르기"
                onChange={(e) => {
                  setDate(e.target.value);
                  setError("");
                }}
              />
            </label>
          ) : null}
          <button className="btn btn--primary" disabled={busy || !text.trim()}>
            {busy ? "읽는 중…" : "추가"}
          </button>
        </div>
        <p id="trigger-status" className="trigger-form__preview" aria-live="polite">
          {busy ? "일정을 읽고 있어요." : saved}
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
