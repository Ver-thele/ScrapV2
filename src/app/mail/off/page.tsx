import type { Metadata } from "next";
import { EmailOffForm } from "@/components/EmailAlerts";
import { APP_NAME } from "@/lib/brand";

export const metadata: Metadata = { title: `이메일 알림 끄기 · ${APP_NAME}`, robots: { index: false } };

/** SPEC §8.13 MAIL-8 메일의 끄기 링크(/mail/off#t=…). 버튼을 눌러야 꺼진다. */
export default function MailOffPage() {
  return (
    <div className="page page--auth">
      <section className="card" aria-labelledby="mail-off-title">
        <h1 id="mail-off-title" className="card__title">
          이메일 알림 끄기
        </h1>
        <EmailOffForm />
      </section>
    </div>
  );
}
