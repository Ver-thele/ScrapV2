import { extractorMode, getEnv } from "@/lib/env";
import { AlertsProvider } from "./AlertsProvider";
import { NavLinks } from "./NavLinks";
import { Onboarding } from "./Onboarding";
import { ToastProvider } from "./Toast";

/**
 * SPEC §10 셸: 데스크톱은 왼쪽 세로 내비, 640px 이하는 하단 탭바(CSS로 전환).
 * AlertsProvider는 내비 배지와 '뭐 사지?' 화면이 같이 쓰도록 셸 전체를 감싼다(NOTI-2).
 * 워드마크 옆 '데모'는 mock 분석기일 때만(SPEC §2). 온보딩(ONB)은 처음 열 때 셸 위에 뜬다.
 */
export function AppShell({ children }: { children: React.ReactNode }) {
  const demo = extractorMode(getEnv()) === "mock";
  return (
    <AlertsProvider>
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
        </nav>
        <main className="main">
          <ToastProvider>{children}</ToastProvider>
        </main>
      </div>
      <Onboarding />
    </AlertsProvider>
  );
}

/** 'Team 2 MVP' 워드마크. '2'만 포인트 색. */
export function Wordmark() {
  return (
    <span className="wordmark">
      Team <span className="wordmark__accent">2</span> MVP
    </span>
  );
}
