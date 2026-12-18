"use client";

/** ONB 온보딩(M4에서 채운다). */
export function Onboarding() {
  return null;
}

/** 설정의 '사용법 다시 보기'. */
export function ReplayOnboardingButton() {
  return (
    <button
      type="button"
      className="btn"
      onClick={() => {
        void import("@/lib/onboarding").then((m) => m.openOnboarding());
      }}
    >
      사용법 다시 보기
    </button>
  );
}
