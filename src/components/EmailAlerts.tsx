"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { openFromEmail, setEmailAlerts, turnOffEmailAlerts } from "@/lib/clientApi";

/** SPEC §8.13 이메일 알림 화면들: 설정의 스위치(MAIL-1), 메일에서 온 화면(MAIL-7), 알림 끄기(MAIL-8). */

const message = (e: unknown) => (e instanceof Error && e.message ? e.message : "잠시 후 다시 시도해 주세요.");

function ErrorText({ text }: { text: string | null }) {
  return text ? (
    <p className="form-error" role="alert">
      {text}
    </p>
  ) : null;
}

/** 메일 링크의 해시(#s=…, #t=…)에서 값을 읽고 주소창에서는 지운다(방문 기록에 남지 않게). */
function takeFromHash(key: string): string | null {
  const value = new URLSearchParams(window.location.hash.slice(1)).get(key);
  window.history.replaceState(null, "", window.location.pathname);
  return value;
}

export function EmailAlertsSwitch({ initial }: { initial: boolean }) {
  const [on, setOn] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function change(next: boolean) {
    setOn(next);
    setBusy(true);
    setError(null);
    try {
      setOn((await setEmailAlerts(next)).enabled);
    } catch (e) {
      setOn(!next);
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <label className="switch-row">
        <span>이메일로 받기</span>
        <input
          type="checkbox"
          role="switch"
          className="switch"
          checked={on}
          disabled={busy}
          onChange={(e) => void change(e.target.checked)}
        />
      </label>
      <ErrorText text={error} />
    </>
  );
}

export function MailLanding() {
  const [needsLogin, setNeedsLogin] = useState(false);
  const started = useRef(false); // 개발 모드에서 effect가 두 번 돌아도 한 번만 센다

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const id = takeFromHash("s");
    if (!id) {
      window.location.replace("/saved");
      return;
    }
    openFromEmail(id)
      .then(({ href }) => (href ? window.location.replace(href) : setNeedsLogin(true)))
      .catch(() => window.location.replace("/saved"));
  }, []);

  if (!needsLogin) {
    return (
      <p className="card__desc" aria-live="polite">
        상품을 여는 중이에요…
      </p>
    );
  }
  return (
    <>
      <p className="card__desc">알림을 받은 계정으로 로그인하면 저장함에서 이 상품을 볼 수 있어요.</p>
      <div className="card__actions">
        <Link className="btn btn--primary" href="/login">
          로그인
        </Link>
      </div>
    </>
  );
}

export function EmailOffForm() {
  const [token, setToken] = useState<string | null>(null);
  const [phase, setPhase] = useState<"reading" | "missing" | "ready" | "busy" | "done">("reading");
  const [error, setError] = useState<string | null>(null);
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const t = takeFromHash("t");
    setToken(t);
    setPhase(t ? "ready" : "missing");
  }, []);

  async function run() {
    if (!token) return;
    setPhase("busy");
    setError(null);
    try {
      await turnOffEmailAlerts(token);
      setPhase("done");
    } catch (e) {
      setError(message(e));
      setPhase("ready");
    }
  }

  if (phase === "reading") return null;
  if (phase === "missing") return <p className="card__desc">메일 아래쪽의 [이메일 알림 끄기]를 다시 눌러 주세요.</p>;
  if (phase === "done") {
    return (
      <p className="card__desc" role="status">
        이메일 알림을 껐어요. 설정에서 언제든 다시 켤 수 있어요.
      </p>
    );
  }
  return (
    <>
      <p className="card__desc">할인이 끝나가는 상품과 담아 둔 상품 소식을 더는 메일로 보내지 않아요.</p>
      <div className="card__actions">
        <button type="button" className="btn btn--primary" onClick={() => void run()} disabled={phase === "busy"}>
          {phase === "busy" ? "끄는 중…" : "알림 끄기"}
        </button>
      </div>
      <ErrorText text={error} />
    </>
  );
}
