import { AlertsProvider } from "./AlertsProvider";
import { HeartIcon } from "./icons";
import { NavLinks } from "./NavLinks";
import { ToastProvider } from "./Toast";

/**
 * SPEC §10 셸: 데스크톱은 왼쪽 세로 내비, 640px 이하는 하단 탭바(CSS로 전환).
 * AlertsProvider는 내비 배지와 알림 화면이 같이 쓰도록 셸 전체를 감싼다(NOTI-2).
 */
export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <AlertsProvider>
      <div className="shell">
        <nav className="nav" aria-label="주요 메뉴">
          <div className="nav__brand">
            <span className="nav__brand-mark">
              <HeartIcon size={18} />
            </span>
            스크랩
          </div>
          <NavLinks />
        </nav>
        <main className="main">
          <ToastProvider>{children}</ToastProvider>
        </main>
      </div>
    </AlertsProvider>
  );
}
