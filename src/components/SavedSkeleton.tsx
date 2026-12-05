/**
 * 저장함·폴더 안·휴지통을 불러오는 동안 보이는 가벼운 뼈대(loading.tsx에서 쓴다).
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
          <ul className="folder-grid">
            {Array.from({ length: 4 }, (_, i) => (
              <li key={i} className="folder skel-card">
                <div className="folder__mosaic skel" />
                <div className="folder__info">
                  <div className="skel skel--line skel--w60" />
                  <div className="skel skel--line skel--w40" />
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
