"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { initialSearch, isPhoneUserAgent, parseInstallParam, withoutInstallParam, type InstallPlatform } from "@/lib/installGuide";
import { InstallGuideDialog } from "./InstallGuideDialog";

type InstallGuide = { open: (platform: InstallPlatform) => void };

// Provider 밖(정적 렌더 테스트 등)에서는 아무것도 하지 않는다
const Ctx = createContext<InstallGuide>({ open: () => {} });

export function useInstallGuide(): InstallGuide {
  return useContext(Ctx);
}

type View = { platform: InstallPlatform; index: number; chrome: boolean };

/**
 * SPEC §8.10 INS 설치 안내 모달의 상태. 셸 전체를 감싸서 사이드바 카드·설정 카드·저장함 아이폰 안내가 같은 모달을 연다.
 * INS-4: 주소에 ?install=android|ios가 있으면(PC 모달의 QR) 열고, 주소창에서 그 값만 지운다.
 */
export function InstallGuideProvider({
  children,
  apkUrl,
  shortcutUrl,
}: {
  children: React.ReactNode;
  apkUrl?: string | null;
  shortcutUrl?: string | null;
}) {
  const [view, setView] = useState<View | null>(null);
  const [env, setEnv] = useState({ phone: false, origin: "" });

  useEffect(() => {
    setEnv({ phone: isPhoneUserAgent(navigator.userAgent, navigator.maxTouchPoints), origin: window.location.origin });
    const fromLink = parseInstallParam(initialSearch());
    if (fromLink) setView({ platform: fromLink, index: 0, chrome: false });
    if (parseInstallParam(window.location.search))
      window.history.replaceState(window.history.state, "", withoutInstallParam(window.location.href));
  }, []);

  const open = useCallback((platform: InstallPlatform) => {
    setEnv({ phone: isPhoneUserAgent(navigator.userAgent, navigator.maxTouchPoints), origin: window.location.origin });
    setView({ platform, index: 0, chrome: false });
  }, []);

  return (
    <Ctx.Provider value={{ open }}>
      {children}
      {view ? (
        <InstallGuideDialog
          platform={view.platform}
          index={view.index}
          chrome={view.chrome}
          phone={env.phone}
          origin={env.origin}
          apkUrl={apkUrl}
          shortcutUrl={shortcutUrl}
          onIndex={(index) => setView((v) => (v ? { ...v, index } : v))}
          onChrome={(chrome) => setView((v) => (v ? { ...v, chrome, index: 0 } : v))}
          onClose={() => setView(null)}
        />
      ) : null}
    </Ctx.Provider>
  );
}
