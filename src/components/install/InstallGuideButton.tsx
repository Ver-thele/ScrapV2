"use client";

import type { InstallPlatform } from "@/lib/installGuide";
import { useInstallGuide } from "./InstallGuideProvider";

/** 설정 카드의 [설치 안내 보기]. 서버 컴포넌트가 쓰므로 함수가 아닌 문자열 props만 받는다. */
export function InstallGuideButton({ platform, label = "설치 안내 보기", primary = true }: { platform: InstallPlatform; label?: string; primary?: boolean }) {
  const guide = useInstallGuide();
  return (
    <button type="button" className={primary ? "btn btn--primary" : "btn"} onClick={() => guide.open(platform)}>
      {label}
    </button>
  );
}
