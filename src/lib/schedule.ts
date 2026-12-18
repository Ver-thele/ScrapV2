/**
 * SCH-1 규칙 기반 일정 해석(이전 src/modules/b/schedule.ts 이식). MVP부터 일정은 Haiku가 해석하고(src/server/schedule/interpreter.ts),
 * 이 규칙은 예비다: 키가 없거나(데모·테스트) 호출이 실패할 때, 그리고 해석 결과가 없는 옛 일정의 추천에 쓴다.
 * 날짜 계산은 kst.ts(SPEC §3): 서버(UTC)·브라우저 어느 시간대에서 돌아도 KST 날짜가 나온다.
 */
import type { TriggerInterpretation } from "@/domain/alert";
import type { Formality } from "@/domain/product";
import { addDaysKst, formatKst, isYmd, todayKst, weekdayKst } from "./kst";

/** 일정 며칠 전부터 알림을 띄울지(DB 제약 notify_on = event_date - 7과 같아야 한다). */
export const NOTIFY_DAYS_BEFORE = 7;

export interface Occasion {
  label: string;
  /** 어울리는 격식. 앞쪽일수록 더 잘 맞음 */
  formality: Formality[];
  /** 상품 attributes.style_tags와 비교할 태그 */
  tags: string[];
}

/** SCH-3 행사 7종 → 격식·태그. */
const OCCASIONS: Array<{ keywords: string[]; occasion: Occasion }> = [
  { keywords: ["결혼식", "웨딩", "하객", "돌잔치", "상견례"], occasion: { label: "결혼식", formality: ["formal", "smart_casual"], tags: ["결혼식", "클래식"] } },
  { keywords: ["면접"], occasion: { label: "면접", formality: ["formal", "smart_casual"], tags: ["오피스", "클래식"] } },
  { keywords: ["출근", "회사", "미팅", "발표", "회의", "출장"], occasion: { label: "출근", formality: ["smart_casual", "formal"], tags: ["오피스", "베이직"] } },
  { keywords: ["데이트", "소개팅"], occasion: { label: "데이트", formality: ["smart_casual", "casual"], tags: ["페미닌", "클래식", "미니멀", "모던"] } },
  { keywords: ["파티", "연말", "송년회", "모임", "생일"], occasion: { label: "파티", formality: ["formal", "smart_casual"], tags: ["파티", "클래식"] } },
  { keywords: ["여행", "캠핑", "등산", "나들이", "피크닉"], occasion: { label: "여행", formality: ["casual"], tags: ["아웃도어", "데일리", "스포티"] } },
  { keywords: ["운동", "헬스", "러닝", "요가"], occasion: { label: "운동", formality: ["casual"], tags: ["스포티"] } },
];

export interface ParsedEvent {
  /** KST "YYYY-MM-DD". 날짜를 못 찾으면 null */
  date: string | null;
  /** 날짜 표현을 뺀 나머지(예: "결혼식"). 비면 원문 */
  title: string;
  occasion: Occasion | null;
}

const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"];
const pad = (n: number) => String(n).padStart(2, "0");

export function findOccasion(text: string): Occasion | null {
  for (const { keywords, occasion } of OCCASIONS) {
    if (keywords.some((k) => text.includes(k))) return occasion;
  }
  return null;
}

/** 날짜 표현 하나를 찾아 [날짜, 매칭된 원문]. today = KST 오늘. 없는 날짜(2월 30일 등)는 못 읽은 것으로 본다. */
function findDate(text: string, today: string): [string, string] | null {
  const shift = (n: number) => addDaysKst(today, n);

  let m = text.match(/(\d{4})[-./](\d{1,2})[-./](\d{1,2})/);
  if (m) {
    const ymd = `${m[1]}-${pad(+m[2]!)}-${pad(+m[3]!)}`;
    return isYmd(ymd) ? [ymd, m[0]] : null;
  }

  // "12월 20일", "12/20" — 이미 지났으면 내년
  m = text.match(/(\d{1,2})\s*월\s*(\d{1,2})\s*일/) ?? text.match(/(?<![\d/])(\d{1,2})\/(\d{1,2})(?![\d/])/);
  if (m) {
    const month = +m[1]!;
    const day = +m[2]!;
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      const year = Number(today.slice(0, 4));
      const thisYear = `${year}-${pad(month)}-${pad(day)}`;
      const ymd = isYmd(thisYear) && thisYear >= today ? thisYear : `${year + 1}-${pad(month)}-${pad(day)}`;
      return isYmd(ymd) ? [ymd, m[0]] : null;
    }
  }

  m = text.match(/(\d{1,3})\s*일\s*(후|뒤)/);
  if (m) return [shift(+m[1]!), m[0]];
  m = text.match(/(\d{1,2})\s*주\s*(후|뒤)/);
  if (m) return [shift(+m[1]! * 7), m[0]];

  // "다음주 수요일", "이번주 토요일", "다다음주 금요일"
  m = text.match(/(다다음\s*주|다음\s*주|이번\s*주|담주)?\s*([월화수목금토일])요일/);
  if (m) {
    const target = WEEKDAYS.indexOf(m[2]!);
    const week = m[1]?.replace(/\s/g, "");
    const todayWd = weekdayKst(today);
    // 한 주는 월요일 시작
    const mondayOffset = (todayWd + 6) % 7;
    const targetOffset = (target + 6) % 7;
    if (week) {
      const weeks = week === "다다음주" ? 2 : week === "이번주" ? 0 : 1;
      return [shift(-mondayOffset + weeks * 7 + targetOffset), m[0]];
    }
    // 그냥 "수요일": 오늘 포함 가장 가까운 그 요일
    return [shift((target - todayWd + 7) % 7), m[0]];
  }

  for (const [word, n] of [["글피", 3], ["모레", 2], ["내일", 1], ["오늘", 0]] as const) {
    if (text.includes(word)) return [shift(n), word];
  }
  return null;
}

/** now의 KST 날짜를 오늘로 보고 문장을 읽는다. */
export function parseEvent(text: string, now: Date = new Date()): ParsedEvent {
  const raw = text.trim();
  const found = findDate(raw, todayKst(now));
  const rest = found ? raw.replace(found[1], " ") : raw;
  // 날짜를 빼고 남은 "에", "에는" 같은 조사 정리
  const title = rest.replace(/\s+/g, " ").trim().replace(/^(에는|에|은|는)\s+/, "").trim();
  return { date: found?.[0] ?? null, title: title || raw, occasion: findOccasion(raw) };
}

/** 규칙 행사 → 일정 해석(SCH-1 예비·옛 일정 하위 호환). 행사가 없으면 빈 해석. */
export function occasionInterpretation(occasion: Occasion | null): TriggerInterpretation {
  return {
    occasion: occasion?.label ?? null,
    categories: [],
    keywords: [],
    formality: occasion ? [...occasion.formality] : [],
    styleTags: occasion ? [...occasion.tags] : [],
  };
}

/** SCH-1 날짜를 못 읽었을 때(400). 화면은 이 문장을 보고 날짜 고르는 칸을 연다. */
export const NO_DATE_MESSAGE = "날짜를 찾지 못했어요. '다음주 수요일', '12월 20일'처럼 적거나 날짜를 골라 주세요.";

/** SCH-2 저장한 뒤 보여 주는 문장: "12월 9일 (수) 결혼식으로 저장했어요". */
export function savedText(title: string, date: string): string {
  return `${formatKst(date)} ${title}${eulo(title)} 저장했어요`;
}

/** 받침이 있으면 "으로", 없거나 ㄹ 받침이면 "로". */
function eulo(word: string): string {
  const last = word.trim().charCodeAt(word.trim().length - 1);
  if (last < 0xac00 || last > 0xd7a3) return "(으)로";
  const jong = (last - 0xac00) % 28;
  return jong === 0 || jong === 8 ? "로" : "으로";
}
