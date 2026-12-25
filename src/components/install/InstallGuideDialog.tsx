"use client";

import { useEffect, useRef, useState } from "react";
import { MeResponseSchema } from "@/domain/device";
import { copyText } from "@/lib/clipboard";
import { installTargetUrl, stepsFor, storageNote, type InstallPlatform } from "@/lib/installGuide";
import { ChevronLeftIcon, XIcon } from "../icons";
import { InstallArt } from "./InstallArt";
import { InstallQr } from "./InstallQr";

export type InstallGuideDialogProps = {
  platform: InstallPlatform;
  index: number;
  /** 안드로이드 '앱 없이 쓰기'(크롬 웹앱 설치) 화면인지 (INS-7) */
  chrome: boolean;
  /** 휴대폰에서 보고 있으면 QR 대신 받기 버튼 (INS-5) */
  phone: boolean;
  /** QR 대상 주소의 origin. 브라우저에서 window.location.origin */
  origin: string;
  apkUrl: string | null | undefined;
  shortcutUrl: string | null | undefined;
  onIndex: (i: number) => void;
  onChrome: (on: boolean) => void;
  onClose: () => void;
};

const HEADINGS = { android: "안드로이드 앱 설치", ios: "아이폰 단축어 설치" } as const;

/**
 * SPEC §8.10 INS 단계 모달. 그리기만 한다(상태는 InstallGuideProvider, 테스트는 정적 렌더링).
 * 스크롤 잠금·포커스 가둠·←/→/Esc는 온보딩(OnboardingDialog)과 같은 방식이다.
 * 기기 코드는 화면에 그리지 않는다(INS-8, §4). [단축어 추가하기]를 누를 때 클립보드로만 간다.
 */
export function InstallGuideDialog(props: InstallGuideDialogProps) {
  const { platform, chrome, phone, onIndex, onClose } = props;
  const steps = stepsFor(platform, chrome);
  const index = Math.max(0, Math.min(props.index, steps.length - 1));
  const step = steps[index]!;
  const last = index === steps.length - 1;
  const ref = useRef<HTMLDivElement>(null);
  const go = (i: number) => onIndex(Math.max(0, Math.min(steps.length - 1, i)));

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
    ref.current?.querySelector<HTMLElement>("[data-install-primary]")?.focus();
  }, [index, chrome]);

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === "Escape") onClose();
    else if (e.key === "ArrowRight") go(index + 1);
    else if (e.key === "ArrowLeft") go(index - 1);
    else if (e.key === "Tab") {
      const els = [...(ref.current?.querySelectorAll<HTMLElement>("a[href], button:not([disabled])") ?? [])];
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

  const showQr = step.action === "start" && !phone;
  const note = step.action === "start" && !chrome ? storageNote(platform, phone) : null;

  return (
    <div className="install" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div
        ref={ref}
        className="install__panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="install-title"
        onKeyDown={onKeyDown}
      >
        <div className="install__head">
          {chrome ? (
            <button type="button" className="text-btn install__back" onClick={() => props.onChrome(false)}>
              <ChevronLeftIcon size={16} />
              앱 설치 안내
            </button>
          ) : (
            <span className="install__eyebrow">{HEADINGS[platform]}</span>
          )}
          <button type="button" className="install__close" aria-label="닫기" onClick={onClose}>
            <XIcon size={20} />
          </button>
        </div>

        <div className="install__art" key={`${chrome}-${step.id}`}>
          {showQr ? <InstallQr value={installTargetUrl(props.origin, platform)} /> : <InstallArt art={step.art} />}
        </div>

        <div className="install__body">
          <p className="install__meta">
            <span className="install__count">
              {index + 1}/{steps.length}
            </span>
            {step.optional ? <span className="install__optional">선택</span> : null}
          </p>
          <h2 id="install-title" className="install__title">
            {chrome ? `크롬에서 앱 설치 · ${step.title}` : step.title}
          </h2>
          <p className="install__text">{phone && step.phoneBody ? step.phoneBody : step.body}</p>

          {step.action === "start" && phone && platform === "android" && !chrome ? (
            <div className="install__cta">
              {props.apkUrl ? (
                <a className="btn btn--primary" href={props.apkUrl} rel="noopener noreferrer">
                  APK 받기
                </a>
              ) : (
                <span className="pill">준비 중이에요</span>
              )}
            </div>
          ) : null}

          {step.action === "add-shortcut" && phone ? (
            <div className="install__cta">
              {props.shortcutUrl ? <ShortcutButton shortcutUrl={props.shortcutUrl} /> : <span className="pill">준비 중이에요</span>}
            </div>
          ) : null}

          {step.tip ? <p className="install__tip">{step.tip}</p> : null}
          {note ? <p className="install__note">{note}</p> : null}

          {step.action === "start" && platform === "android" && !chrome ? (
            <button type="button" className="text-btn install__alt" onClick={() => props.onChrome(true)}>
              앱 설치가 어렵다면 → 크롬에서 앱 설치
            </button>
          ) : null}
        </div>

        <div className="install__foot">
          <div className="install__dots" aria-hidden="true">
            {steps.map((s, i) => (
              <span key={s.id} className={`install__dot${i === index ? " install__dot--on" : ""}`} />
            ))}
          </div>
          <div className="install__actions">
            {index > 0 ? (
              <button type="button" className="btn" onClick={() => go(index - 1)}>
                이전
              </button>
            ) : null}
            <button type="button" className="btn btn--primary" data-install-primary onClick={() => (last ? onClose() : go(index + 1))}>
              {last ? "완료" : "다음"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * 아이폰 [단축어 추가하기]: 화면이 뜰 때 기기 코드를 미리 받아 두고, 누른 순간 복사한 뒤 iCloud 링크로 간다
 * (iOS는 누른 이벤트 안에서만 클립보드 쓰기를 허용한다). 코드는 화면에 그리지 않는다.
 */
function ShortcutButton({ shortcutUrl }: { shortcutUrl: string }) {
  const [code, setCode] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    fetch("/api/me", { cache: "no-store" })
      .then(async (res) => MeResponseSchema.parse(await res.json()).code)
      .then((c) => alive && setCode(c))
      .catch(() => alive && setError("기기 코드를 불러오지 못했어요. 설정 화면에서 코드를 복사해 주세요."));
    return () => {
      alive = false;
    };
  }, []);

  async function add() {
    if (!code) return;
    try {
      await copyText(code);
    } catch {
      setError("코드를 복사하지 못했어요. 설정 화면에서 [코드 복사]를 누른 뒤 다시 시도해 주세요.");
      return;
    }
    window.location.href = shortcutUrl;
  }

  return (
    <>
      <button type="button" className="btn btn--primary" disabled={!code} aria-busy={!code && !error} onClick={() => void add()}>
        단축어 추가하기
      </button>
      {error ? (
        <p className="install__error" role="alert">
          {error}
        </p>
      ) : null}
    </>
  );
}
