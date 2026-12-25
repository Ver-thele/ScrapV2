"use client";

import { useEffect, useState } from "react";
import { isPhoneUserAgent } from "@/lib/installGuide";
import { useInstallGuide } from "./install/InstallGuideProvider";

/**
 * 저장함 첫 화면 아래 "아이폰에서 쓰고 싶으신가요?"(SPEC §7.3). 누르면 사이드바·설정과 같은 아이폰 설치 안내 모달(INS)을 연다.
 * 서버는 기기 종류를 모르니 브라우저에서 판단한다. iPhone·iPad(데스크톱 모드 iPad 포함)만 보여 준다.
 */
export function IosShortcutHint() {
  const [visible, setVisible] = useState(false);
  const guide = useInstallGuide();

  useEffect(() => {
    const ua = navigator.userAgent;
    setVisible(isPhoneUserAgent(ua, navigator.maxTouchPoints) && !ua.includes("Android"));
  }, []);

  if (!visible) return null;

  return (
    <div className="ios-hint">
      <button type="button" className="ios-hint__btn" onClick={() => guide.open("ios")}>
        <QuestionIcon />
        아이폰에서 쓰고 싶으신가요?
      </button>
    </div>
  );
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
