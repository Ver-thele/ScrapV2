"use client";

import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  markOnboardingSeen,
  ONBOARDING_OPEN_EVENT,
  onboardingSlides,
  shouldShowOnboarding,
  type OnboardingSlide,
} from "@/lib/onboarding";
import { initialSearch } from "@/lib/installGuide";
import { ANDROID_APP_UA_TOKEN } from "@/lib/nativeApp";
import { Wordmark } from "./Wordmark";

function safeStorage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/**
 * SPEC §8.9 ONB 첫 실행 온보딩. 기기 저장소에 "봤음"이 없으면 셸 위에 전체 화면으로 띄운다.
 * 서버 렌더링에서는 아무것도 그리지 않는다(저장소는 브라우저에만 있다). 설정의 '사용법 다시 보기'가 이벤트로 다시 연다.
 */
export function Onboarding() {
  const pathname = usePathname() ?? "/";
  const [open, setOpen] = useState(false);
  const [index, setIndex] = useState(0);
  const [app, setApp] = useState(false);

  useEffect(() => {
    setApp(navigator.userAgent.includes(ANDROID_APP_UA_TOKEN));
    // 설치 안내 링크(?install=)로 열었으면 띄우지 않는다. Provider가 주소에서 지워도 처음 값(initialSearch)을 본다.
    if (shouldShowOnboarding(safeStorage(), pathname, initialSearch())) setOpen(true);
    const reopen = () => {
      setIndex(0);
      setOpen(true);
    };
    window.addEventListener(ONBOARDING_OPEN_EVENT, reopen);
    return () => window.removeEventListener(ONBOARDING_OPEN_EVENT, reopen);
    // 첫 화면에서 한 번만 판단한다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const close = useCallback(() => {
    markOnboardingSeen(safeStorage());
    setOpen(false);
  }, []);

  if (!open) return null;
  return (
    <OnboardingDialog
      slides={onboardingSlides(app)}
      index={index}
      onIndex={setIndex}
      onClose={close}
      onEnableWatch={() => {
        close();
        // 설정의 스크린샷 자동 담기 카드로(권한 안내가 거기 있다)
        window.location.assign("/settings#screenshot-watch");
      }}
    />
  );
}

/** 화면 그리기만 하는 부분(테스트는 이걸 정적으로 렌더링한다). */
export function OnboardingDialog({
  slides,
  index,
  onIndex,
  onClose,
  onEnableWatch,
}: {
  slides: OnboardingSlide[];
  index: number;
  onIndex: (i: number) => void;
  onClose: () => void;
  onEnableWatch: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const touchX = useRef<number | null>(null);
  const slide = slides[Math.min(index, slides.length - 1)]!;
  const last = index >= slides.length - 1;
  const go = (i: number) => onIndex(Math.max(0, Math.min(slides.length - 1, i)));

  // 열린 동안 뒤 화면 스크롤을 막고, 포커스를 대화상자 안에 둔다
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const before = document.activeElement as HTMLElement | null;
    return () => {
      document.body.style.overflow = prev;
      before?.focus?.();
    };
  }, []);
  useEffect(() => {
    ref.current?.querySelector<HTMLElement>("[data-onb-primary]")?.focus();
  }, [index]);

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === "ArrowRight") go(index + 1);
    else if (e.key === "ArrowLeft") go(index - 1);
    else if (e.key === "Escape") onClose();
    else if (e.key === "Tab") {
      const els = [...(ref.current?.querySelectorAll<HTMLElement>("button:not([disabled])") ?? [])];
      if (!els.length) return;
      const first = els[0]!;
      const lastEl = els[els.length - 1]!;
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        lastEl.focus();
      } else if (!e.shiftKey && document.activeElement === lastEl) {
        e.preventDefault();
        first.focus();
      }
    }
  }

  return (
    <div
      ref={ref}
      className="onb"
      role="dialog"
      aria-modal="true"
      aria-labelledby="onb-title"
      onKeyDown={onKeyDown}
      onTouchStart={(e) => (touchX.current = e.touches[0]?.clientX ?? null)}
      onTouchEnd={(e) => {
        const start = touchX.current;
        const end = e.changedTouches[0]?.clientX;
        touchX.current = null;
        if (start == null || end == null || Math.abs(end - start) < 50) return;
        go(index + (end < start ? 1 : -1));
      }}
    >
      <div className="onb__top">
        <Wordmark />
        <button type="button" className="text-btn onb__skip" onClick={onClose}>
          건너뛰기
        </button>
      </div>

      <div className="onb__body" key={slide.id}>
        <p className="onb__step" aria-hidden="true">
          {String(index + 1).padStart(2, "0")}
        </p>
        <h2 id="onb-title" className="onb__title">
          {slide.title}
        </h2>
        {slide.body ? <p className="onb__text">{slide.body}</p> : null}
        {slide.items ? (
          <dl className="onb__list">
            {slide.items.map((it) => (
              <div key={it.label} className="onb__item">
                <dt className="onb__label">{it.label}</dt>
                <dd className="onb__desc">{it.text}</dd>
              </div>
            ))}
          </dl>
        ) : null}
      </div>

      <div className="onb__bottom">
        <div className="onb__dots" aria-label={`${slides.length}장 중 ${index + 1}번째`} role="img">
          {slides.map((s, i) => (
            <span key={s.id} className={"onb__dot" + (i === index ? " onb__dot--on" : "")} />
          ))}
        </div>
        <div className="onb__actions">
          {slide.id === "watch" ? (
            <>
              <button type="button" className="btn" onClick={() => go(index + 1)}>
                나중에
              </button>
              <button type="button" className="btn btn--primary" data-onb-primary onClick={onEnableWatch}>
                지금 켜기
              </button>
            </>
          ) : (
            <>
              {index > 0 ? (
                <button type="button" className="btn" onClick={() => go(index - 1)}>
                  이전
                </button>
              ) : null}
              <button
                type="button"
                className="btn btn--primary"
                data-onb-primary
                onClick={() => (last ? onClose() : go(index + 1))}
              >
                {last ? "시작하기" : "다음"}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

/** 첫 실행 안내(ONB)를 다시 연다. 사용법 화면(GUIDE-3)에서 쓴다. */
export function ReplayOnboardingButton({ label = "사용법 다시 보기" }: { label?: string }) {
  return (
    <button
      type="button"
      className="btn"
      onClick={() => {
        void import("@/lib/onboarding").then((m) => m.openOnboarding());
      }}
    >
      {label}
    </button>
  );
}
