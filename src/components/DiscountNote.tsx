/** SAV-8 할인 기간 안내. 저장함 메인 아래와 ⋯ 메뉴의 '할인 종료일' 밑에 같은 문장을 쓴다. */
export const DISCOUNT_PERIOD_NOTE = "할인 기간은 판매 페이지에 적혀 있을 때만 보여요. 상시 할인은 표시되지 않아요.";

export function DiscountNote({ className = "discount-note" }: { className?: string }) {
  return <p className={className}>{DISCOUNT_PERIOD_NOTE}</p>;
}
