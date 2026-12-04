import type { Metadata } from "next";

export const metadata: Metadata = { title: "정리 · 스크랩" };

/** SPEC §8.7 정리 카드. 내용은 S3. */
export default function CardsPage() {
  return (
    <div className="page">
      <h1 className="page__title">정리</h1>
      <section className="card empty">
        <p className="empty__text">24시간 안에 할인이 끝나는 저장 상품이 없어요.</p>
      </section>
    </div>
  );
}
