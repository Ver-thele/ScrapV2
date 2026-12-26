/**
 * 위시핀 심벌 '꽂은 카드'(BRAND-2): 상품 카드에 핀을 꽂은 모양. 이 path 하나가 정본이다.
 * 고치면 npm run gen:icons로 웹·안드로이드 아이콘을 다시 만든다(테스트가 어긋남을 잡는다).
 */
export const MARK_PATH =
  "M33.5 34H32A14 14 0 0 0 18 48V76A14 14 0 0 0 32 90H68A14 14 0 0 0 82 76V48A14 14 0 0 0 68 34H66.5A17 17 0 0 1 53 46.7V63A3 3 0 0 1 47 63V46.7A17 17 0 0 1 33.5 34Z" +
  "M50 18A11.5 11.5 0 1 0 50 41A11.5 11.5 0 1 0 50 18Z";

/** 심벌을 담는 정사각형(왼쪽 위 x·y, 한 변) */
export const MARK_BOX = { x: 14, y: 18, size: 72 } as const;
export const MARK_VIEWBOX = `${MARK_BOX.x} ${MARK_BOX.y} ${MARK_BOX.size} ${MARK_BOX.size}`;
