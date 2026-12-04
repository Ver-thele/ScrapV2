/**
 * SPEC §3 날짜·시간. 기준 시간대는 Asia/Seoul(UTC+9, 서머타임 없음).
 * 서버(UTC)의 로컬 시간대에 기대지 않도록 +9시간 고정 오프셋과 getUTC*만 쓴다.
 * 달력 날짜는 "YYYY-MM-DD" 문자열로 다룬다.
 */

const KST_OFFSET_MS = 9 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"] as const;

export type Season = "spring" | "summer" | "fall" | "winter";

const YMD_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** 형식과 실제 존재하는 날짜인지 함께 본다(2026-02-31은 거짓). */
export function isYmd(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const m = YMD_RE.exec(value);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const t = new Date(Date.UTC(y, mo - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === mo - 1 && t.getUTCDate() === d;
}

function assertYmd(ymd: string): void {
  if (!isYmd(ymd)) throw new Error("날짜 형식이 올바르지 않아요 (YYYY-MM-DD)");
}

/** ymd를 그날 00:00 UTC의 ms로(달력 계산용 내부 표현). */
function ymdToUtcMs(ymd: string): number {
  assertYmd(ymd);
  const [y, m, d] = ymd.split("-").map(Number) as [number, number, number];
  return Date.UTC(y, m - 1, d);
}

function utcMsToYmd(ms: number): string {
  const t = new Date(ms);
  const y = t.getUTCFullYear();
  const m = String(t.getUTCMonth() + 1).padStart(2, "0");
  const d = String(t.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/** 어떤 시각이 KST로 며칠인지. */
export function toKstYmd(at: Date | string): string {
  const ms = typeof at === "string" ? Date.parse(at) : at.getTime();
  if (Number.isNaN(ms)) throw new Error("시각 형식이 올바르지 않아요");
  return utcMsToYmd(ms + KST_OFFSET_MS);
}

/** KST 기준 오늘 "YYYY-MM-DD". */
export function todayKst(now: Date = new Date()): string {
  return toKstYmd(now);
}

/** 그날 23:59:59 KST의 ISO 문자열(UTC). */
export function endOfDayKst(ymd: string): string {
  return new Date(ymdToUtcMs(ymd) + DAY_MS - 1000 - KST_OFFSET_MS).toISOString();
}

/** 그날 00:00:00 KST의 ISO 문자열(UTC). 하루 집계(분석 횟수 등)의 시작점. */
export function startOfDayKst(ymd: string): string {
  return new Date(ymdToUtcMs(ymd) - KST_OFFSET_MS).toISOString();
}

export function addDaysKst(ymd: string, days: number): string {
  return utcMsToYmd(ymdToUtcMs(ymd) + days * DAY_MS);
}

/** 달력 날짜 차이(to - from), 일 단위. */
export function daysBetweenKst(from: string, to: string): number {
  return Math.round((ymdToUtcMs(to) - ymdToUtcMs(from)) / DAY_MS);
}

/** 0 = 일요일 … 6 = 토요일. */
export function weekdayKst(ymd: string): number {
  return new Date(ymdToUtcMs(ymd)).getUTCDay();
}

/** "12월 9일 (수)" */
export function formatKst(ymd: string): string {
  const t = new Date(ymdToUtcMs(ymd));
  return `${t.getUTCMonth() + 1}월 ${t.getUTCDate()}일 (${WEEKDAYS[t.getUTCDay()]})`;
}

/** 12~2월 겨울, 3~5월 봄, 6~8월 여름, 9~11월 가을. */
export function seasonOfKst(ymd: string): Season {
  const month = new Date(ymdToUtcMs(ymd)).getUTCMonth() + 1;
  if (month === 12 || month <= 2) return "winter";
  if (month <= 5) return "spring";
  if (month <= 8) return "summer";
  return "fall";
}
