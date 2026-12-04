/**
 * SCH-3 "사기 좋은 저장 상품" 고르기(이전 src/modules/b/recommend.ts 이식). 결정 대기 상품을 일정(날짜·행사)에 맞춰
 * 점수로 줄 세운다. 상품 목록을 받아 계산만 하는 순수 함수라서, 샀거나 지운 상품은 다음 조회 때 자연히 빠진다.
 * 바꾼 점: 일정 끝 시각을 endOfDayKst로("T23:59:59" 로컬 해석 제거), Date.now() 대신 now를 받는다, 휴지통 제외(TR-2).
 */
import type { Recommendation } from "@/domain/alert";
import type { Product, Season } from "@/domain/product";
import { endOfDayKst, seasonOfKst } from "./kst";
import type { Occasion } from "./schedule";

/** 추천 최대 개수. */
export const RECOMMEND_LIMIT = 6;

const SEASON_KO: Record<Season, string> = { spring: "봄", summer: "여름", fall: "가을", winter: "겨울" };
const FORMALITY_KO = { formal: "격식 있는 옷", smart_casual: "단정한 옷", casual: "편한 옷" } as const;

export function recommendForEvent(
  products: readonly Product[],
  event: { date: string; occasion: Occasion | null },
  now: Date = new Date(),
  limit = RECOMMEND_LIMIT,
): Recommendation[] {
  const season = seasonOfKst(event.date);
  const eventEnd = Date.parse(endOfDayKst(event.date));
  const nowMs = now.getTime();
  const out: Recommendation[] = [];

  for (const p of products) {
    if (p.status !== "saved" || p.deletedAt !== null) continue;
    const a = p.attributes;
    // 계절 정보가 있는데 일정 계절과 안 맞으면 제외(정보가 없으면 판단 보류)
    if (a.season.length && !a.season.includes(season)) continue;

    let score = 0;
    const reasons: string[] = [];
    if (event.occasion) {
      const tag = event.occasion.tags.find((t) => a.style_tags.includes(t));
      const fIdx = a.formality ? event.occasion.formality.indexOf(a.formality) : -1;
      // 행사가 있으면 태그나 격식 중 하나는 맞아야 추천
      if (!tag && fIdx < 0) continue;
      if (tag) {
        score += 3;
        reasons.push(`${tag} 스타일`);
      }
      if (fIdx >= 0) {
        score += fIdx === 0 ? 2 : 1;
        reasons.push(FORMALITY_KO[a.formality!]);
      }
    }
    if (a.season.includes(season)) {
      score += 1;
      reasons.push(`${SEASON_KO[season]} 옷`);
    }
    if (p.mustBuy) {
      score += 2;
      reasons.push("무조건 살 것");
    }
    const ends = p.discount.endsAt ? Date.parse(p.discount.endsAt) : null;
    if (p.discount.isOnSale) {
      score += 1;
      // 일정 전에 할인이 끝나면 지금 사는 게 이득
      if (ends !== null && ends > nowMs && ends < eventEnd) {
        score += 1;
        reasons.push("일정 전에 할인 종료");
      } else {
        reasons.push("할인 중");
      }
    }
    out.push({ product: p, score, reasons });
  }

  return out
    .sort((x, y) => y.score - x.score || x.product.name.localeCompare(y.product.name, "ko"))
    .slice(0, limit);
}
