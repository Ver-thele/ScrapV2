/**
 * 저장함·폴더 안·휴지통·설정(loading.tsx)과 알림·정리(처음 불러오기)를 기다리는 동안 보이는 가벼운 뼈대.
 * 실제 화면과 같은 레이아웃 클래스를 써서, 내용이 들어와도 자리가 크게 움직이지 않게 한다.
 */
export function SavedSkeleton({ variant }: { variant: "folders" | "products" | "trash" }) {
  const withComposer = variant !== "trash";
  return (
    <div className={withComposer ? "page page--with-composer" : "page"} aria-busy="true">
      <p className="visually-hidden" role="status">
        불러오는 중이에요
      </p>
      <div aria-hidden="true">
        {variant === "folders" ? null : <div className="skel skel--back" />}
        <div className="page__head">
          <div className="skel skel--title" />
          {variant === "folders" ? null : <div className="skel skel--line skel--count" />}
        </div>

        {variant === "folders" ? (
          <ul className="shelves">
            {[0, 1, 2].map((i) => (
              <li key={i} className="shelf">
                <div className="shelf__head">
                  <div className="skel skel--line skel--w40" />
                </div>
                <div className="shelf__row">
                  {[0, 1, 2, 3].map((j) => (
                    <div key={j} className="shelf__cell">
                      <div className="shelf__thumb skel" />
                    </div>
                  ))}
                </div>
              </li>
            ))}
          </ul>
        ) : null}

        {variant === "products" ? (
          <div className="product-grid">
            {Array.from({ length: 6 }, (_, i) => (
              <div key={i}>
                <div className="product skel-card">
                  <div className="product__photo skel" />
                  <div className="product__body">
                    <div className="skel skel--line skel--w40" />
                    <div className="skel skel--line skel--w80" />
                    <div className="skel skel--line skel--w60" />
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : null}

        {variant === "trash" ? (
          <ul className="trash-list">
            {Array.from({ length: 3 }, (_, i) => (
              <li key={i} className="trash-item skel-card">
                <div className="trash-item__photo skel" />
                <div className="trash-item__body">
                  <div className="skel skel--line skel--w80" />
                  <div className="skel skel--line skel--w40" />
                </div>
              </li>
            ))}
          </ul>
        ) : null}

        {withComposer ? <div className="composer skel-composer" /> : null}
      </div>
    </div>
  );
}

function LoadingStatus() {
  return (
    <p className="visually-hidden" role="status">
      불러오는 중이에요
    </p>
  );
}

/** 설정 화면을 불러오는 동안 보이는 뼈대(settings/loading.tsx). */
export function SettingsSkeleton() {
  return (
    <div className="page" aria-busy="true">
      <LoadingStatus />
      <div aria-hidden="true">
        <div className="page__head">
          <div className="skel skel--title" />
        </div>
        {Array.from({ length: 4 }, (_, i) => (
          <section key={i} className="card">
            <div className="skel skel--line skel--w40" />
            <div className="skel skel--line skel--w80" />
            <div className="skel skel--line skel--w60" />
          </section>
        ))}
      </div>
    </div>
  );
}

/** 알림을 처음 불러오는 동안 제목 아래에 보이는 뼈대(AlertsView). */
export function AlertsSkeleton() {
  return (
    <section className="alerts__section" aria-busy="true">
      <LoadingStatus />
      <ul className="mb-list" aria-hidden="true">
        {Array.from({ length: 2 }, (_, i) => (
          <li key={i} className="mb-item">
            <span className="thumb thumb--md">
              <span className="thumb__img skel skel--fill" />
            </span>
            <span className="skel-stack">
              <span className="skel skel--line skel--w40" />
              <span className="skel skel--line skel--w80" />
              <span className="skel skel--line skel--w60" />
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** 정리 카드를 처음 불러오는 동안 덱 자리에 보이는 뼈대(CardsView). */
export function CardSkeleton() {
  return (
    <div className="swipe-card" aria-busy="true">
      <LoadingStatus />
      <div className="swipe-card__photo" aria-hidden="true">
        <div className="skel skel--fill" />
      </div>
      <div className="swipe-card__body" aria-hidden="true">
        <div className="skel skel--line skel--w40" />
        <div className="skel skel--line skel--w80" />
        <div className="skel skel--line skel--w60" />
      </div>
    </div>
  );
}
