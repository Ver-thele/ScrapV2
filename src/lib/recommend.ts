/**
 * SCH-3 "사기 좋은 저장 상품" 고르기(이전 src/modules/b/recommend.ts 이식 + MVP 쇼핑 전반). 결정 대기 상품을
 * 일정(날짜·해석)에 맞춰 점수로 줄 세운다. 순수 함수라 샀거나 지운 상품은 다음 조회 때 자연히 빠진다.
 *
 * 해석(TriggerInterpretation)에 조건이 하나라도 있으면 다음 중 하나는 맞아야 후보가 된다:
 *   분류(소분류 +4 / 대분류만 +2), 낱말이 이름·브랜드·소분류·태그에 있음(+3), 옷 스타일 태그(+3), 격식(+2/+1).
 * 그 밖의 점수는 이전과 같다: 계절 +1(계절 정보가 있는 상품만, 안 맞으면 제외), 무조건 살 것 +2, 할인 +1, 일정 전 할인 종료 +1.
 * 바꾼 점(이전 대비): 일정 끝 시각을 endOfDayKst로, now를 받는다, 휴지통 제외(TR-2), 행사 대신 해석을 받는다.
 */
import type { Recommendation, TriggerInterpretation } from "@/domain/alert";
import type { Product, Season } from "@/domain/product";
import { endOfDayKst, seasonOfKst } from "./kst";
import { occasionInterpretation, type Occasion } from "./schedule";

/** 추천 최대 개수. */
export const RECOMMEND_LIMIT = 6;

const SEASON_KO: Record<Season, string> = { spring: "봄", summer: "여름", fall: "가을", winter: "겨울" };
const FORMALITY_KO = { formal: "격식 있는 옷", smart_casual: "단정한 옷", casual: "편한 옷" } as const;

export interface RecommendEvent {
  date: string;
  /** 저장된 해석. 없으면 occasion(규칙)으로 만든다 */
  interpretation?: TriggerInterpretation | null;
  occasion?: Occasion | null;
}

function hasCriteria(i: TriggerInterpretation): boolean {
  return i.categories.length + i.keywords.length + i.formality.length + i.styleTags.length > 0;
}

export function recommendForEvent(
  products: readonly Product[],
  event: RecommendEvent,
  now: Date = new Date(),
  limit = RECOMMEND_LIMIT,
): Recommendation[] {
  const want = event.interpretation ?? occasionInterpretation(event.occasion ?? null);
  const strict = hasCriteria(want);
  const keywords = want.keywords.map((k) => k.toLowerCase()).filter((k) => k.length >= 1);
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
    let matched = false;
    const reasons: string[] = [];
    const reason = (r: string) => {
      if (!reasons.includes(r)) reasons.push(r);
    };

    // 분류: 소분류까지 맞으면 더 높게
    const subHit = want.categories.find((c) => c.main === p.category.main && c.sub === p.category.sub);
    const mainHit = subHit ? null : want.categories.find((c) => c.main === p.category.main);
    if (subHit) {
      score += 4;
      matched = true;
      reason(p.category.sub);
    } else if (mainHit) {
      score += 2;
      matched = true;
      reason(p.category.main);
    }

    // 낱말: 이름·브랜드·소분류·태그
    if (keywords.length) {
      const hay = [p.name, p.brand ?? "", p.category.sub, ...a.style_tags].join(" ").toLowerCase();
      const kw = want.keywords.find((k) => k.length >= 1 && hay.includes(k.toLowerCase()));
      if (kw) {
        score += 3;
        matched = true;
        reason(kw);
      }
    }

    // 옷: 스타일 태그·격식(이전 점수 그대로)
    const tag = want.styleTags.find((t) => a.style_tags.includes(t));
    const fIdx = a.formality ? want.formality.indexOf(a.formality) : -1;
    if (tag) {
      score += 3;
      matched = true;
      reason(`${tag} 스타일`);
    }
    if (fIdx >= 0) {
      score += fIdx === 0 ? 2 : 1;
      matched = true;
      reason(FORMALITY_KO[a.formality!]);
    }

    if (strict && !matched) continue;

    if (a.season.includes(season)) {
      score += 1;
      reason(`${SEASON_KO[season]} 옷`);
    }
    if (p.mustBuy) {
      score += 2;
      reason("무조건 살 것");
    }
    const ends = p.discount.endsAt ? Date.parse(p.discount.endsAt) : null;
    if (p.discount.isOnSale) {
      score += 1;
      // 일정 전에 할인이 끝나면 지금 사는 게 이득
      if (ends !== null && ends > nowMs && ends < eventEnd) {
        score += 1;
        reason("일정 전에 할인 종료");
      } else {
        reason("할인 중");
      }
    }
    out.push({ product: p, score, reasons });
  }

  return out
    .sort((x, y) => y.score - x.score || x.product.name.localeCompare(y.product.name, "ko"))
    .slice(0, limit);
}
