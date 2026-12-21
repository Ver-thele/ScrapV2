import type { Metadata } from "next";
import { APP_NAME } from "@/lib/brand";
import { ForgotPasswordForm } from "@/components/AuthForms";

export const metadata: Metadata = { title: `비밀번호 찾기 · ${APP_NAME}`, robots: { index: false } };

/** SPEC §4.1 비밀번호 재설정 메일 받기. */
export default function ForgotPasswordPage() {
  return (
    <div className="page page--auth">
      <section className="card" aria-labelledby="forgot-title">
        <h1 id="forgot-title" className="card__title">
          비밀번호 찾기
        </h1>
        <p className="card__desc">가입한 이메일을 입력하면 비밀번호를 바꾸는 링크를 보내요.</p>
        <ForgotPasswordForm />
      </section>
    </div>
  );
}
