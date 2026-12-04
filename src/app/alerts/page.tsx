import type { Metadata } from "next";

export const metadata: Metadata = { title: "알림 · 스크랩" };

/** SPEC §8.6 알림 화면. 내용은 S3. */
export default function AlertsPage() {
  return (
    <div className="page">
      <h1 className="page__title">알림</h1>
      <section className="card empty">
        <p className="empty__text">아직 볼 알림이 없어요.</p>
      </section>
    </div>
  );
}
