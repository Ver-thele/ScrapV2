"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";

export type ToastData = { text: string; action?: { label: string; href: string }; error?: boolean };

/** 성공 알림 4초, 실패 문장은 길어서 5초. */
const TOAST_MS = 4000;
const ERROR_TOAST_MS = 5000;

export function useToast() {
  const [toast, setToast] = useState<ToastData | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const show = useCallback((t: ToastData) => {
    setToast(t);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setToast(null), t.error ? ERROR_TOAST_MS : TOAST_MS);
  }, []);
  const hide = useCallback(() => setToast(null), []);
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);
  return { toast, show, hide };
}

export function Toast({ toast, onClose }: { toast: ToastData | null; onClose: () => void }) {
  return (
    <div className="toast-region" role="status" aria-live="polite">
      {toast ? (
        <div className={"toast" + (toast.error ? " toast--error" : "")}>
          <span className="toast__text">{toast.text}</span>
          {toast.action ? (
            <Link className="toast__action" href={toast.action.href} onClick={onClose}>
              {toast.action.label}
            </Link>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
