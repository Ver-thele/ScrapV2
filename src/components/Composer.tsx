import { ClipIcon, SendIcon } from "./icons";

/**
 * SPEC §7.1 저장함 하단 입력창. S0에서는 자리와 모양만 둔다(동작은 S1).
 * 모바일은 탭바 바로 위, 데스크톱은 본문 하단 가운데(최대 720px).
 */
export function Composer() {
  return (
    <form className="composer" aria-label="상품 담기">
      <button type="button" className="icon-btn" aria-label="사진 첨부" disabled>
        <ClipIcon />
      </button>
      <label className="visually-hidden" htmlFor="composer-input">
        상품 링크
      </label>
      <input
        id="composer-input"
        className="composer__input"
        type="text"
        placeholder="상품 링크를 붙여넣거나 스크린샷을 올려 주세요"
        disabled
        aria-describedby="composer-soon"
      />
      <span id="composer-soon" className="visually-hidden">
        곧 쓸 수 있어요
      </span>
      <button type="submit" className="icon-btn icon-btn--primary" aria-label="담기" disabled>
        <SendIcon />
      </button>
    </form>
  );
}
