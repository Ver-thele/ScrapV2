"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { DeviceCodeSchema } from "@/domain/device";
import { linkDevice } from "@/lib/clientApi";

/** 성공하면 화면 전체를 새로 불러온다(서버가 새 sid 쿠키로 저장함을 다시 읽도록). */
function goToSaved() {
  window.location.assign("/saved");
}

/**
 * SPEC §4 /link: 해시(#<코드>)에서 코드를 읽고 → 확인 버튼 → POST /api/link.
 * 해시는 서버 로그에 남지 않는다. 읽은 뒤에는 주소창에서도 지운다. 코드는 화면에 보이지 않는다(설정 화면에서만 보인다).
 */
export function LinkConfirm() {
  const [phase, setPhase] = useState<"reading" | "missing" | "ready">("reading");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let fromHash = window.location.hash.slice(1);
    try {
      fromHash = decodeURIComponent(fromHash);
    } catch {
      // 그대로 검사해서 형식 오류로 처리한다
    }
    const parsed = DeviceCodeSchema.safeParse(fromHash.trim());
    window.history.replaceState(null, "", window.location.pathname);
    if (parsed.success) {
      setCode(parsed.data);
      setPhase("ready");
    } else {
      setPhase("missing");
    }
  }, []);

  async function confirm() {
    setBusy(true);
    setError(null);
    try {
      await linkDevice(code);
      goToSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : "이어 쓰지 못했어요. 잠시 후 다시 시도해 주세요.");
      setBusy(false);
    }
  }

  if (phase === "reading") return <p className="card__desc">링크를 확인하고 있어요…</p>;

  if (phase === "missing") {
    return (
      <section className="card" aria-labelledby="link-title">
        <h1 id="link-title" className="card__title">
          이어 쓰기 링크가 올바르지 않아요
        </h1>
        <p className="card__desc">다른 기기의 설정 화면에서 “이어 쓰기 링크”를 다시 복사해서 열어 주세요.</p>
        <div className="card__actions">
          <Link className="btn" href="/saved">
            저장함으로 가기
          </Link>
        </div>
      </section>
    );
  }

  return (
    <section className="card" aria-labelledby="link-title">
      <h1 id="link-title" className="card__title">
        다른 기기의 저장함으로 이어 쓸까요?
      </h1>
      <p className="card__desc">
        이 기기에서 지금 보이는 저장함 대신, 링크를 보낸 기기의 저장함이 보여요. 지금 저장함으로 다시 돌아오려면 이 기기의 코드가
        필요하니, 필요하면 먼저 설정 화면에서 코드를 복사해 두세요.
      </p>
      <div className="card__actions">
        <button type="button" className="btn btn--primary" onClick={confirm} disabled={busy}>
          {busy ? "바꾸는 중…" : "이어 쓰기"}
        </button>
        <Link className="btn" href="/saved">
          취소
        </Link>
      </div>
      {error ? (
        <p className="form-error" role="alert">
          {error}
        </p>
      ) : null}
    </section>
  );
}

/** SPEC §8.8 설정 화면 "코드 입력" 쪽 이어 쓰기: 다른 기기의 코드를 붙여넣는다. */
export function LinkByCode() {
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const code = value.trim();
    if (!code) return;
    if (!window.confirm("지금 보이는 저장함 대신, 입력한 코드의 저장함을 보여 드려요. 계속할까요?")) return;
    setBusy(true);
    setError(null);
    try {
      await linkDevice(code);
      goToSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "이어 쓰지 못했어요. 잠시 후 다시 시도해 주세요.");
      setBusy(false);
    }
  }

  return (
    <form className="link-form" onSubmit={submit}>
      <label className="field-label" htmlFor="link-code">
        다른 기기의 코드 붙여넣기
      </label>
      <div className="code-row">
        <input
          id="link-code"
          className="text-input"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          autoComplete="off"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          inputMode="text"
          placeholder="다른 기기에서 복사한 코드"
        />
        <button type="submit" className="btn" disabled={busy || value.trim() === ""}>
          {busy ? "바꾸는 중…" : "이 코드로 바꾸기"}
        </button>
      </div>
      {error ? (
        <p className="form-error" role="alert">
          {error}
        </p>
      ) : null}
    </form>
  );
}
