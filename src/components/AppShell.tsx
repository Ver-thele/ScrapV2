import { extractorMode, getEnv } from "@/lib/env";
import { AlertsProvider } from "./AlertsProvider";
import { InstallGuideProvider } from "./install/InstallGuideProvider";
import { SidebarInstallCard } from "./install/SidebarInstallCard";
import { HelpLink } from "./HelpLink";
import { NavLinks } from "./NavLinks";
import { Onboarding } from "./Onboarding";
import { ToastProvider } from "./Toast";
import { Wordmark } from "./Wordmark";

export { Wordmark };

/**
 * SPEC §10 셸: 데스크톱은 왼쪽 세로 내비, 640px 이하는 하단 탭바(CSS로 전환).
 * AlertsProvider는 내비 배지와 '뭐 사지?' 화면이 같이 쓰도록 셸 전체를 감싼다(NOTI-2).
 * 워드마크 옆 '데모'는 mock 분석기일 때만(SPEC §2). 온보딩(ONB)은 처음 열 때 셸 위에 뜬다.
 * 내비 맨 아래 '휴대폰에서도 담기' 카드(INS-1)는 데스크톱에서만 보이고, 안드로이드 앱 안에서는 그리지 않는다.
 */
export function AppShell({
  children,
  shortcutUrl,
  apkUrl,
  inApp = false,
}: {
  children: React.ReactNode;
  shortcutUrl?: string | null;
  apkUrl?: string | null;
  inApp?: boolean;
}) {
  const demo = extractorMode(getEnv()) === "mock";
  return (
    <AlertsProvider>
      <InstallGuideProvider apkUrl={apkUrl} shortcutUrl={shortcutUrl}>
        <div className="shell">
          <nav className="nav" aria-label="주요 메뉴">
            <div className="nav__brand">
              <Wordmark />
              {demo ? (
                <span className="nav__demo" title="담은 상품 정보가 예시 데이터로 채워져요">
                  데모
                </span>
              ) : null}
            </div>
            <NavLinks />
            {inApp ? null : <SidebarInstallCard />}
          </nav>
          <main className="main">
            <HelpLink />
            <ToastProvider>{children}</ToastProvider>
          </main>
        </div>
        <Onboarding />
      </InstallGuideProvider>
    </AlertsProvider>
  );
}
