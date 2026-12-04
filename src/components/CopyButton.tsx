"use client";

import { useEffect, useState } from "react";

/**
 * 값을 클립보드에 복사한다. 결과는 aria-live로 읽어 준다.
 * value가 함수면 누른 순간에 만든다(예: 브라우저 주소가 들어가는 이어 쓰기 링크).
 */
export function CopyButton({ value, label = "복사" }: { value: string | (() => string); label?: string }) {
  const [status, setStatus] = useState<"idle" | "done" | "fail">("idle");

  useEffect(() => {
    if (status === "idle") return;
    const t = setTimeout(() => setStatus("idle"), 2000);
    return () => clearTimeout(t);
  }, [status]);

  async function copy() {
    const text = typeof value === "function" ? value() : value;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        // http(로컬)나 오래된 브라우저용
        const el = document.createElement("textarea");
        el.value = text;
        el.setAttribute("readonly", "");
        el.style.position = "fixed";
        el.style.opacity = "0";
        document.body.appendChild(el);
        el.select();
        const ok = document.execCommand("copy");
        el.remove();
        if (!ok) throw new Error("copy");
      }
      setStatus("done");
    } catch {
      setStatus("fail");
    }
  }

  return (
    <>
      <button type="button" className="btn btn--primary" onClick={copy}>
        {label}
      </button>
      <span className="copy-status" role="status" aria-live="polite">
        {status === "done" ? "복사했어요" : status === "fail" ? "길게 눌러 복사해 주세요" : ""}
      </span>
    </>
  );
}

/**
 * 이어 쓰기 링크(/link#<코드>) 복사. 브라우저 주소가 필요해서 누른 순간에 만든다.
 * 서버 컴포넌트는 함수를 클라이언트 컴포넌트에 넘길 수 없으므로, 코드(문자열)만 받아 여기서 함수를 만든다.
 */
export function CopyLinkButton({ code, label = "이어 쓰기 링크 복사" }: { code: string; label?: string }) {
  return <CopyButton value={() => `${window.location.origin}/link#${code}`} label={label} />;
}
