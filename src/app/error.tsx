"use client";

/** 화면을 그리다 실패했을 때(예: 저장소 연결 실패). 셸(내비)은 그대로 두고 본문만 바꾼다. */
export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="page">
      <section className="card empty" role="alert">
        <p className="empty__text">화면을 불러오지 못했어요. 잠시 후 다시 시도해 주세요.</p>
        <p className="empty__action">
          <button type="button" className="btn btn--primary" onClick={reset}>
            다시 시도
          </button>
        </p>
      </section>
    </div>
  );
}
