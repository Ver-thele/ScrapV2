"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ENTRY_COOKIE, ENTRY_MAX_AGE_SECONDS, PASSWORD_MIN } from "@/domain/auth";
import { logIn, logOut, requestPasswordReset, resetPassword, signUp } from "@/lib/clientApi";

/**
 * SPEC §4.1 이메일 계정 화면들. 로그인은 선택이다: [게스트로 로그인]을 고르면 기기 코드로 그대로 쓴다.
 * 성공하면 화면 전체를 새로 불러온다(서버가 바뀐 sid 쿠키로 저장함을 다시 읽도록).
 */
function goToSaved(delayMs = 0) {
  if (delayMs === 0) window.location.assign("/saved");
  else window.setTimeout(() => window.location.assign("/saved"), delayMs);
}

const message = (e: unknown, fallback: string) => (e instanceof Error && e.message ? e.message : fallback);

function signedInText(merged: number) {
  return merged > 0
    ? `로그인했어요. 이 기기에 담아 둔 상품 ${merged}개를 계정 저장함으로 옮겼어요.`
    : "로그인했어요. 저장함으로 이동할게요.";
}

/** 로그인·가입 성공: 담아 둔 상품을 옮겼으면 잠깐 알려 주고 저장함으로. */
function afterSignedIn(merged: number, setDone: (t: string) => void, prefix = "") {
  if (merged > 0) {
    setDone(prefix + signedInText(merged));
    goToSaved(2500);
  } else {
    goToSaved();
  }
}

/** 메일 링크(#token_hash=…)에서 토큰을 읽고 주소창에서는 지운다(서버 로그·방문 기록에 남지 않게). */
function useTokenFromHash(): { phase: "reading" | "missing" | "ready"; token: string } {
  const [state, setState] = useState<{ phase: "reading" | "missing" | "ready"; token: string }>({ phase: "reading", token: "" });
  useEffect(() => {
    const params = new URLSearchParams(window.location.hash.slice(1));
    const token = (params.get("token_hash") ?? "").trim();
    window.history.replaceState(null, "", window.location.pathname);
    setState(token ? { phase: "ready", token } : { phase: "missing", token: "" });
  }, []);
  return state;
}

function ErrorText({ text }: { text: string | null }) {
  return text ? (
    <p className="form-error" role="alert">
      {text}
    </p>
  ) : null;
}

function DoneText({ text }: { text: string }) {
  return (
    <p className="auth-done" role="status">
      {text}
    </p>
  );
}

/** 이름표는 화면에 안 보이게 두고(스크린리더용), 칸 안에 회색 안내 글자를 쓴다. */
function Field(props: {
  id: string;
  label: string;
  placeholder: string;
  type: "email" | "password";
  autoComplete: "email" | "current-password" | "new-password";
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <div className="auth-field">
      <label className="visually-hidden" htmlFor={props.id}>
        {props.label}
      </label>
      <input
        id={props.id}
        className="text-input text-input--plain"
        type={props.type}
        inputMode={props.type === "email" ? "email" : undefined}
        autoComplete={props.autoComplete}
        autoCapitalize="off"
        spellCheck={false}
        required
        placeholder={props.placeholder}
        value={props.value}
        onChange={(e) => props.onChange(e.target.value)}
      />
    </div>
  );
}

const EMAIL_PLACEHOLDER = "이메일을 입력하세요";
const PASSWORD_PLACEHOLDER = `${PASSWORD_MIN}자리 이상 입력하세요`;
const AGAIN_PLACEHOLDER = "비밀번호를 한 번 더 입력하세요";

function checkNewPassword(password: string, again: string): string | null {
  if (password.length < PASSWORD_MIN) return `비밀번호는 ${PASSWORD_MIN}자리 이상 입력하세요.`;
  if (password !== again) return "두 비밀번호가 달라요. 다시 입력해 주세요.";
  return null;
}

/** [게스트로 로그인]: 로그인 없이 이 기기 코드로 쓴다. 다음부터 시작 화면을 건너뛴다. */
function continueAsGuest() {
  try {
    document.cookie = `${ENTRY_COOKIE}=guest; Max-Age=${ENTRY_MAX_AGE_SECONDS}; Path=/; SameSite=Lax`;
  } catch {
    // 쿠키를 못 써도 이번에는 그대로 저장함으로 간다
  }
  goToSaved();
}

/** §4.1 시작 화면(/, /login): 이메일·비밀번호, [로그인], [게스트로 로그인]. */
export function StartLogin() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!email.trim() || !password) return setError("이메일과 비밀번호를 입력해 주세요.");
    setBusy(true);
    setError(null);
    try {
      const { merged } = await logIn(email, password);
      afterSignedIn(merged, setDone);
    } catch (err) {
      setError(message(err, "로그인하지 못했어요. 잠시 후 다시 시도해 주세요."));
      setBusy(false);
    }
  }

  if (done) return <DoneText text={done} />;
  return (
    <form className="auth-form" onSubmit={submit} noValidate>
      <Field
        id="auth-email"
        label="이메일"
        placeholder={EMAIL_PLACEHOLDER}
        type="email"
        autoComplete="email"
        value={email}
        onChange={setEmail}
      />
      <Field
        id="auth-password"
        label="비밀번호"
        placeholder={PASSWORD_PLACEHOLDER}
        type="password"
        autoComplete="current-password"
        value={password}
        onChange={setPassword}
      />
      <ErrorText text={error} />
      <button type="submit" className="btn btn--primary auth-submit" disabled={busy}>
        {busy ? "로그인하는 중…" : "로그인"}
      </button>
      <button type="button" className="btn btn--guest auth-submit" onClick={continueAsGuest} disabled={busy}>
        게스트로 로그인
      </button>
      <p className="auth-links">
        <Link href="/signup">회원가입</Link>
        <span aria-hidden="true">·</span>
        <Link href="/forgot-password">비밀번호 찾기</Link>
      </p>
    </form>
  );
}

/** §4.1 ACC-1 회원가입: 확인 메일 없이 바로 로그인. */
export function SignupForm() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [again, setAgain] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!email.trim()) return setError("이메일을 입력해 주세요.");
    const problem = checkNewPassword(password, again);
    if (problem) return setError(problem);
    setBusy(true);
    setError(null);
    try {
      const { merged } = await signUp(email, password);
      afterSignedIn(merged, setDone, "가입했어요. ");
    } catch (err) {
      setError(message(err, "가입하지 못했어요. 잠시 후 다시 시도해 주세요."));
      setBusy(false);
    }
  }

  if (done) return <DoneText text={done} />;
  return (
    <form className="auth-form" onSubmit={submit} noValidate>
      <Field
        id="auth-email"
        label="이메일"
        placeholder={EMAIL_PLACEHOLDER}
        type="email"
        autoComplete="email"
        value={email}
        onChange={setEmail}
      />
      <Field
        id="auth-new-password"
        label="비밀번호"
        placeholder={PASSWORD_PLACEHOLDER}
        type="password"
        autoComplete="new-password"
        value={password}
        onChange={setPassword}
      />
      <Field
        id="auth-new-password-again"
        label="비밀번호 확인"
        placeholder={AGAIN_PLACEHOLDER}
        type="password"
        autoComplete="new-password"
        value={again}
        onChange={setAgain}
      />
      <ErrorText text={error} />
      <button type="submit" className="btn btn--primary auth-submit" disabled={busy}>
        {busy ? "가입하는 중…" : "가입하기"}
      </button>
      <p className="auth-links">
        이미 계정이 있나요? <Link href="/login">로그인</Link>
      </p>
    </form>
  );
}

/** §4.1 ACC-6 비밀번호 찾기: 재설정 메일(SMTP가 있어야 팀원 밖으로도 간다, docs/AUTH.md). */
export function ForgotPasswordForm() {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await requestPasswordReset(email);
      setSent(true);
    } catch (err) {
      setError(message(err, "메일을 보내지 못했어요. 잠시 후 다시 시도해 주세요."));
    } finally {
      setBusy(false);
    }
  }

  if (sent) return <DoneText text="가입한 이메일이면 비밀번호를 바꾸는 링크를 보냈어요. 메일을 확인해 주세요." />;
  return (
    <form className="auth-form" onSubmit={submit} noValidate>
      <Field
        id="auth-email"
        label="이메일"
        placeholder={EMAIL_PLACEHOLDER}
        type="email"
        autoComplete="email"
        value={email}
        onChange={setEmail}
      />
      <ErrorText text={error} />
      <button type="submit" className="btn btn--primary auth-submit" disabled={busy || !email}>
        {busy ? "보내는 중…" : "재설정 메일 받기"}
      </button>
      <p className="auth-links">
        <Link href="/login">로그인으로 돌아가기</Link>
      </p>
    </form>
  );
}

export function ResetPasswordForm() {
  const { phase, token } = useTokenFromHash();
  const [password, setPassword] = useState("");
  const [again, setAgain] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const problem = checkNewPassword(password, again);
    if (problem) return setError(problem);
    setBusy(true);
    setError(null);
    try {
      const { merged } = await resetPassword(token, password);
      setDone(`비밀번호를 바꿨어요. ${signedInText(merged)}`);
      goToSaved(merged > 0 ? 2500 : 1200);
    } catch (err) {
      setError(message(err, "비밀번호를 바꾸지 못했어요. 잠시 후 다시 시도해 주세요."));
      setBusy(false);
    }
  }

  if (phase === "reading") return <p className="card__desc">링크를 확인하고 있어요…</p>;
  if (phase === "missing")
    return (
      <div>
        <p className="card__desc">비밀번호 재설정 링크가 올바르지 않아요. 메일의 링크를 다시 열어 주세요.</p>
        <div className="card__actions">
          <Link className="btn" href="/login">
            로그인으로 가기
          </Link>
        </div>
      </div>
    );
  if (done) return <DoneText text={done} />;
  return (
    <form className="auth-form" onSubmit={submit} noValidate>
      <Field
        id="auth-reset-password"
        label="새 비밀번호"
        placeholder={PASSWORD_PLACEHOLDER}
        type="password"
        autoComplete="new-password"
        value={password}
        onChange={setPassword}
      />
      <Field
        id="auth-reset-password-again"
        label="새 비밀번호 확인"
        placeholder={AGAIN_PLACEHOLDER}
        type="password"
        autoComplete="new-password"
        value={again}
        onChange={setAgain}
      />
      <ErrorText text={error} />
      <button type="submit" className="btn btn--primary auth-submit" disabled={busy || !password || !again}>
        {busy ? "바꾸는 중…" : "비밀번호 바꾸기"}
      </button>
    </form>
  );
}

export function LogoutButton() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run() {
    setBusy(true);
    setError(null);
    try {
      await logOut();
      goToSaved();
    } catch (err) {
      setError(message(err, "로그아웃하지 못했어요. 잠시 후 다시 시도해 주세요."));
      setBusy(false);
    }
  }

  return (
    <>
      <button type="button" className="btn" onClick={run} disabled={busy}>
        {busy ? "로그아웃하는 중…" : "로그아웃"}
      </button>
      <ErrorText text={error} />
    </>
  );
}
