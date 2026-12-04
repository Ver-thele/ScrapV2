"use client";

import Link from "next/link";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";

/** 토스트 안의 버튼: 링크로 가거나(href) 그 자리에서 실행한다(onClick, 예: 5초 되돌리기). */
export type ToastAction = { label: string } & ({ href: string; onClick?: never } | { onClick: () => void; href?: never });
export type ToastData = {
  text: string;
  action?: ToastAction;
  error?: boolean;
  /** 보여 주는 시간(ms). 기본은 성공 4초, 실패 5초. */
  ms?: number;
};

/** 성공 알림 4초, 실패 문장은 길어서 5초. */
const TOAST_MS = 4000;
const ERROR_TOAST_MS = 5000;

type ToastApi = { show: (t: ToastData) => void; hide: () => void };
const ToastContext = createContext<ToastApi | null>(null);

/**
 * 토스트는 화면(페이지)이 아니라 셸에 하나만 둔다. 폴더가 비어 저장함으로 이동하거나 다른 화면으로 가도
 * [되돌리기]가 남아 있어야 하기 때문이다(TR-1).
 */
export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toast, setToast] = useState<ToastData | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const hide = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    setToast(null);
  }, []);
  const show = useCallback((t: ToastData) => {
    setToast(t);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setToast(null), t.ms ?? (t.error ? ERROR_TOAST_MS : TOAST_MS));
  }, []);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const api = useMemo(() => ({ show, hide }), [show, hide]);
  return (
    <ToastContext.Provider value={api}>
      {children}
      <div className="toast-region" role="status" aria-live="polite">
        {toast ? (
          <div className={"toast" + (toast.error ? " toast--error" : "")}>
            <span className="toast__text">{toast.text}</span>
            {toast.action?.href !== undefined ? (
              <Link className="toast__action" href={toast.action.href} onClick={hide}>
                {toast.action.label}
              </Link>
            ) : toast.action ? (
              <button
                type="button"
                className="toast__action"
                onClick={() => {
                  const run = toast.action?.onClick;
                  hide();
                  run?.();
                }}
              >
                {toast.action.label}
              </button>
            ) : null}
          </div>
        ) : null}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastApi {
  const api = useContext(ToastContext);
  if (!api) throw new Error("ToastProvider 안에서만 쓸 수 있어요");
  return api;
}
