import type { Metadata } from "next";
import { APP_NAME } from "@/lib/brand";
import { ResetPasswordForm } from "@/components/AuthForms";

export const metadata: Metadata = { title: `새 비밀번호 · ${APP_NAME}`, robots: { index: false } };

/** SPEC §4.1 재설정 메일의 링크(/reset-password#token_hash=…). 해시는 브라우저에서만 읽는다. */
export default function ResetPasswordPage() {
  return (
    <div className="page page--auth">
      <section className="card" aria-labelledby="reset-title">
        <h1 id="reset-title" className="card__title">
          새 비밀번호
        </h1>
        <ResetPasswordForm />
      </section>
    </div>
  );
}
