"use client";

import { useEffect, useRef, useState } from "react";
import { MeResponseSchema } from "@/domain/device";
import { XIcon } from "./icons";

/**
 * 저장함 첫 화면 아래 "아이폰에서 쓰고 싶으신가요?" 안내(SPEC §7.3).
 * 누르면 안내 시트가 열리고, [단축어 추가하기]를 누르면 기기 코드를 클립보드에 복사한 뒤
 * iCloud 단축어 링크로 이동한다. 단축어의 가져오기 질문에 그 코드를 붙여넣으면 된다.
 * 기기 코드는 화면에 보여 주지 않는다(SPEC §4: 코드는 설정 화면에서만 보여 준다).
 */
export function IosShortcutHint({ shortcutUrl }: { shortcutUrl: string }) {
  const [visible, setVisible] = useState(false);
  const [code, setCode] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);

  // 서버는 기기 종류를 모르니 브라우저에서 판단한다. iPhone·iPad(데스크톱 모드 iPad 포함)만 보여 준다.
  useEffect(() => {
    const ua = navigator.userAgent;
    setVisible(/iPhone|iPad|iPod/.test(ua) || (ua.includes("Macintosh") && navigator.maxTouchPoints > 1));
  }, []);

  async function openSheet() {
    setError(null);
    dialog.current?.showModal();
    if (code) return;
    // 시트를 여는 순간 코드를 미리 받아 둔다. 버튼을 누른 순간 곧바로 복사해야 iOS가 클립보드 쓰기를 허용한다.
    try {
      const res = await fetch("/api/me", { cache: "no-store" });
      setCode(MeResponseSchema.parse(await res.json()).code);
    } catch {
      setError("기기 코드를 불러오지 못했어요. 설정 화면에서 코드를 복사해 주세요.");
    }
  }

  async function addShortcut() {
    if (!code) return;
    try {
      await copyText(code);
    } catch {
      setError("코드를 복사하지 못했어요. 설정 화면에서 [코드 복사]를 누른 뒤 다시 시도해 주세요.");
      return;
    }
    window.location.href = shortcutUrl;
  }

  if (!visible) return null;

  return (
    <>
      <div className="ios-hint">
        <button type="button" className="ios-hint__btn" onClick={() => void openSheet()}>
          <QuestionIcon />
          아이폰에서 쓰고 싶으신가요?
        </button>
      </div>

      <dialog ref={dialog} className="ios-sheet" aria-labelledby="ios-sheet-title">
        <div className="ios-sheet__head">
          <h2 id="ios-sheet-title" className="ios-sheet__title">
            공유 버튼으로 바로 담기
          </h2>
          <button type="button" className="ios-sheet__close" aria-label="닫기" onClick={() => dialog.current?.close()}>
            <XIcon size={20} />
          </button>
        </div>
        <ol className="ios-sheet__steps">
          <li>아래 버튼을 누르면 내 기기 코드가 복사되고, 단축어 추가 화면이 열려요.</li>
          <li>코드를 묻는 칸에 붙여넣고 [단축어 추가]를 눌러요.</li>
          <li>쇼핑 앱이나 사파리에서 공유 → “찜에 담기”를 누르면 저장함에 들어와요.</li>
        </ol>
        {error ? (
          <p className="ios-sheet__error" role="alert">
            {error}
          </p>
        ) : null}
        <button type="button" className="btn btn--primary ios-sheet__cta" disabled={!code} onClick={() => void addShortcut()}>
          {code ? "단축어 추가하기" : "준비 중…"}
        </button>
        <p className="ios-sheet__note">기기 코드는 내 저장함 열쇠예요. 다른 사람에게 보내지 마세요.</p>
      </dialog>
    </>
  );
}

async function copyText(text: string) {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }
  // 오래된 브라우저용
  const el = document.createElement("textarea");
  el.value = text;
  el.setAttribute("readonly", "");
  el.style.position = "fixed";
  el.style.opacity = "0";
  document.body.appendChild(el);
  el.select();
  const ok = document.execCommand("copy");
  el.remove();
  if (!ok) throw new Error("copy");
}

function QuestionIcon() {
  return (
    <svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <circle cx="12" cy="12" r="9" />
      <path d="M9.6 9.3a2.5 2.5 0 0 1 4.8.9c0 1.7-2.4 2.2-2.4 3.6" />
      <path d="M12 17h.01" />
    </svg>
  );
}
