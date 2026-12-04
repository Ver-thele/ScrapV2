/**
 * 휴지통 보관 기간 계산(SPEC §8.4). 서버·클라이언트 둘 다 쓴다.
 * 삭제한 시각(UTC) 기준 경과 시간으로만 계산한다. 달력 날짜(KST)와 서버 시간대에 기대지 않는다.
 * TRASH_DAYS는 One-way door(SPEC §2): 바꾸기 전에 사람에게 묻는다.
 */

export const TRASH_DAYS = 30;
/** TR-1: 삭제 뒤 [되돌리기] 토스트를 띄우는 시간(Two-way door). */
export const UNDO_MS = 5000;

const DAY_MS = 24 * 60 * 60 * 1000;

/** 이 시각(포함) 이전에 삭제된 휴지통 상품은 영구 삭제 대상이다. */
export function trashCutoffIso(now: Date): string {
  return new Date(now.getTime() - TRASH_DAYS * DAY_MS).toISOString();
}

/** TR-4: 삭제한 지 정확히 30일이 되는 순간부터 만료. */
export function isTrashExpired(deletedAt: string, now: Date): boolean {
  return Date.parse(deletedAt) <= now.getTime() - TRASH_DAYS * DAY_MS;
}

/** TR-3 "N일 후 영구 삭제": 남은 시간을 올림한 일수. 방금 지웠으면 30, 마지막 날은 1. */
export function trashDaysLeft(deletedAt: string, now: Date = new Date()): number {
  const leftMs = Date.parse(deletedAt) + TRASH_DAYS * DAY_MS - now.getTime();
  return Math.min(TRASH_DAYS, Math.max(1, Math.ceil(leftMs / DAY_MS)));
}
