/**
 * 휴대폰 공유하기로 받은 필드에서 상품 링크 하나를 고른다.
 * 쇼핑 앱·크롬은 주소를 url 대신 text에 "상품명 https://… 문구"로 넣는 경우가 많다.
 */
const URL_RE = /https?:\/\/[^\s<>"']+/;
const TRAILING_PUNCT = /[.,;:!?)\]}」』"'”’]+$/;

/** 링크도 파일도 없을 때 사용자에게 보여 주는 문장(/share, /api/ingest 공통). */
export const NO_LINK_MESSAGE = "공유한 내용에서 상품 링크를 찾지 못했어요. 스크린샷으로 공유해 보세요.";

export function pickSharedUrl(fields: { url?: string | null; text?: string | null; title?: string | null }): string | null {
  for (const value of [fields.url, fields.text, fields.title]) {
    const found = value?.match(URL_RE)?.[0];
    if (found) return found.replace(TRAILING_PUNCT, "");
  }
  return null;
}
