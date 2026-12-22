"use client";

import { useInstallGuide } from "./InstallGuideProvider";

/** SPEC §8.10 INS-1 데스크톱 사이드바 맨 아래 카드. 640px 이하(하단 탭바)에서는 CSS로 숨긴다. */
export function SidebarInstallCard() {
  const guide = useInstallGuide();
  return (
    <section className="nav-install" aria-labelledby="nav-install-title">
      <h2 id="nav-install-title" className="nav-install__title">
        휴대폰에서도 담기
      </h2>
      <p className="nav-install__desc">쇼핑 앱의 공유 버튼으로 바로 담아요.</p>
      <div className="nav-install__actions">
        <button type="button" className="nav-install__btn" onClick={() => guide.open("android")}>
          안드로이드
        </button>
        <button type="button" className="nav-install__btn" onClick={() => guide.open("ios")}>
          아이폰
        </button>
      </div>
    </section>
  );
}
