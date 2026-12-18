"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { AlertsResponse, Badge } from "@/domain/alert";
import { DATA_CHANGED_EVENT, fetchAlerts } from "@/lib/clientApi";

/**
 * NOTI-2: GET /api/alerts 하나로 배지와 알림 화면을 같이 채운다(셸에 하나만 둔다).
 * NOTI-3: 앱을 열 때, 창이 다시 포커스될 때, 상품·알림·일정·정리 카드에서 무언가 바꿨을 때(DATA_CHANGED_EVENT) 다시 센다.
 * NOTI-4: 탭 제목 앞에 알림 배지 수를 붙인다 "(2) Team 2 MVP".
 */

export type AlertsState = {
  data: AlertsResponse | null;
  /** 처음 불러오기를 마쳤는지(실패해도 true) */
  loaded: boolean;
  /** 마지막 불러오기의 오류 문장 */
  error: string | null;
  refresh: () => Promise<void>;
};

/** 화면 표시 테스트가 값을 직접 넣을 수 있게 내보낸다. */
export const AlertsContext = createContext<AlertsState | null>(null);
const ZERO: Badge = { alerts: 0, cards: 0 };

export function AlertsProvider({ children }: { children: React.ReactNode }) {
  const [data, setData] = useState<AlertsResponse | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // 늦게 온 응답이 새 응답을 덮어쓰지 않게 순번을 둔다
  const seq = useRef(0);

  const refresh = useCallback(async () => {
    const mine = ++seq.current;
    try {
      const next = await fetchAlerts();
      if (mine !== seq.current) return;
      setData(next);
      setError(null);
    } catch (e) {
      if (mine !== seq.current) return;
      setError(e instanceof Error ? e.message : "알림을 불러오지 못했어요.");
    } finally {
      if (mine === seq.current) setLoaded(true);
    }
  }, []);

  useEffect(() => {
    void refresh();
    const onFocus = () => void refresh();
    const onVisible = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener(DATA_CHANGED_EVENT, onFocus);
    return () => {
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener(DATA_CHANGED_EVENT, onFocus);
    };
  }, [refresh]);

  useTitleBadge(data?.badge.alerts ?? 0);

  const value = useMemo(() => ({ data, loaded, error, refresh }), [data, loaded, error, refresh]);
  return <AlertsContext.Provider value={value}>{children}</AlertsContext.Provider>;
}

export function useAlerts(): AlertsState {
  const v = useContext(AlertsContext);
  if (!v) throw new Error("useAlerts는 AlertsProvider 안에서만 써요");
  return v;
}

export function useBadge(): Badge {
  return useContext(AlertsContext)?.data?.badge ?? ZERO;
}

const COUNT_PREFIX = /^\(\d+\+?\) /;

/** "(N) " + 화면 제목. 0이면 붙이지 않는다. */
export function titleWithCount(title: string, count: number): string {
  const base = title.replace(COUNT_PREFIX, "");
  if (count <= 0) return base;
  return `(${count > 99 ? "99+" : count}) ${base}`;
}

/**
 * NOTI-4. 화면을 옮기면 Next가 <title>을 새 화면 제목으로 바꾸므로, <head>를 지켜보다가 숫자를 다시 붙인다.
 */
function useTitleBadge(count: number) {
  useEffect(() => {
    const apply = () => {
      const want = titleWithCount(document.title, count);
      if (document.title !== want) document.title = want;
    };
    apply();
    const observer = new MutationObserver(apply);
    observer.observe(document.head, { subtree: true, childList: true, characterData: true });
    return () => observer.disconnect();
  }, [count]);
}
