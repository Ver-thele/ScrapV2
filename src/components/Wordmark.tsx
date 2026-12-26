import { APP_NAME } from "@/lib/brand";
import { MARK_PATH, MARK_VIEWBOX } from "@/lib/brandMark";

/** 위시핀 로고(BRAND-1): 포인트 색 심벌 + 이름. 크기는 놓인 자리의 글자 크기를 따른다. */
export function Wordmark() {
  return (
    <span className="wordmark">
      <svg className="wordmark__mark" viewBox={MARK_VIEWBOX} aria-hidden="true" focusable="false">
        <path d={MARK_PATH} fill="currentColor" />
      </svg>
      {APP_NAME}
    </span>
  );
}
