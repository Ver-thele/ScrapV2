import type { Metadata } from "next";
import { Composer } from "@/components/Composer";
import { ArrowDownIcon, HeartIcon } from "@/components/icons";

export const metadata: Metadata = { title: "저장함 · 스크랩" };

/** SPEC §8.1 저장함. S0은 SAV-5 빈 상태와 하단 입력창 자리만. */
export default function SavedPage() {
  return (
    <div className="page page--with-composer">
      <h1 className="page__title">저장함</h1>
      <section className="card empty" aria-live="polite">
        <div className="empty__icon">
          <HeartIcon size={28} />
        </div>
        <p className="empty__text">아직 담은 상품이 없어요. 아래 입력창에 상품 링크나 스크린샷을 넣어 보세요</p>
        <div className="empty__arrow">
          <ArrowDownIcon />
        </div>
      </section>
      <Composer />
    </div>
  );
}
