import type { Metadata } from "next";
import { MailLanding } from "@/components/EmailAlerts";
import { APP_NAME } from "@/lib/brand";

export const metadata: Metadata = { title: `담아 둔 상품 · ${APP_NAME}`, robots: { index: false } };

/** SPEC §8.13 MAIL-7 메일의 [살지 정하기](/mail?s=…). 누른 것을 기록하고 상품 카드로 보낸다. */
export default function MailPage() {
  return (
    <div className="page page--auth">
      <section className="card" aria-labelledby="mail-title">
        <h1 id="mail-title" className="card__title">
          담아 둔 상품
        </h1>
        <MailLanding />
      </section>
    </div>
  );
}
