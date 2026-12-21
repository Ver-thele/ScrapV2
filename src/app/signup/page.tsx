import type { Metadata } from "next";
import { APP_NAME } from "@/lib/brand";
import { SignupForm } from "@/components/AuthForms";

export const metadata: Metadata = { title: `회원가입 · ${APP_NAME}`, robots: { index: false } };

/** SPEC §4.1 ACC-1 회원가입: 이메일·비밀번호 → 바로 로그인(확인 메일 없음). */
export default function SignupPage() {
  return (
    <div className="page page--auth">
      <section className="card" aria-labelledby="signup-title">
        <h1 id="signup-title" className="card__title">
          회원가입
        </h1>
        <p className="card__desc">이메일은 로그인과 비밀번호 찾기에만 써요. 가입하면 바로 로그인돼요.</p>
        <SignupForm />
      </section>
    </div>
  );
}
