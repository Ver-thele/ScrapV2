import { describe, expect, it } from "vitest";
import {
  addDaysKst,
  daysBetweenKst,
  endOfDayKst,
  formatKst,
  isYmd,
  seasonOfKst,
  startOfDayKst,
  toKstYmd,
  todayKst,
  weekdayKst,
} from "@/lib/kst";

describe("§3 테스트 환경", () => {
  it("§3 테스트는 TZ=UTC에서 돈다", () => {
    expect(process.env.TZ).toBe("UTC");
    expect(new Date("2026-06-01T00:00:00Z").getTimezoneOffset()).toBe(0);
  });
});

describe("§3 todayKst / toKstYmd", () => {
  it("§3 KST 자정 경계: UTC 14:59:59는 아직 그날, 15:00:00부터 다음 날", () => {
    expect(todayKst(new Date("2026-12-08T14:59:59.999Z"))).toBe("2026-12-08");
    expect(todayKst(new Date("2026-12-08T15:00:00.000Z"))).toBe("2026-12-09");
  });

  it("§3 UTC로는 전날 밤이어도 KST로는 다음 날 아침", () => {
    expect(todayKst(new Date("2026-12-31T20:00:00Z"))).toBe("2027-01-01");
  });

  it("§3 toKstYmd는 ISO 문자열도 받는다", () => {
    expect(toKstYmd("2026-02-28T15:00:00Z")).toBe("2026-03-01");
  });

  it("§3 todayKst 기본값은 지금 시각", () => {
    expect(isYmd(todayKst())).toBe(true);
  });
});

describe("§3 endOfDayKst", () => {
  it("§3 그날 23:59:59 KST = UTC 14:59:59", () => {
    expect(endOfDayKst("2026-12-09")).toBe("2026-12-09T14:59:59.000Z");
  });

  it("§3 endOfDayKst 결과를 다시 KST로 바꾸면 같은 날", () => {
    expect(toKstYmd(endOfDayKst("2027-01-01"))).toBe("2027-01-01");
  });

  it("§3 형식이 틀리거나 없는 날짜는 거절", () => {
    expect(() => endOfDayKst("2026-2-1")).toThrow();
    expect(() => endOfDayKst("2026-02-31")).toThrow();
  });
});

describe("§3 startOfDayKst", () => {
  it("§3 그날 00:00:00 KST = 전날 UTC 15:00:00", () => {
    expect(startOfDayKst("2026-12-04")).toBe("2026-12-03T15:00:00.000Z");
    expect(startOfDayKst("2027-01-01")).toBe("2026-12-31T15:00:00.000Z");
  });
});

describe("§3 addDaysKst / daysBetweenKst", () => {
  it("§3 월말·연말을 넘긴다", () => {
    expect(addDaysKst("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDaysKst("2026-03-01", -1)).toBe("2026-02-28");
    expect(addDaysKst("2028-02-28", 1)).toBe("2028-02-29");
  });

  it("§3 일정 알림일 = 행사일 - 7일", () => {
    expect(addDaysKst("2026-12-05", -7)).toBe("2026-11-28");
  });

  it("§3 daysBetweenKst는 달력 날짜 차이(뒤 - 앞)", () => {
    expect(daysBetweenKst("2026-12-04", "2026-12-04")).toBe(0);
    expect(daysBetweenKst("2026-12-04", "2026-12-09")).toBe(5);
    expect(daysBetweenKst("2026-12-09", "2026-12-04")).toBe(-5);
    expect(daysBetweenKst("2026-12-31", "2027-03-01")).toBe(60);
  });
});

describe("§3 formatKst / weekdayKst", () => {
  it('§3 formatKst → "12월 9일 (수)"', () => {
    expect(formatKst("2026-12-09")).toBe("12월 9일 (수)");
    expect(formatKst("2027-01-03")).toBe("1월 3일 (일)");
  });

  it("§3 weekdayKst: 0=일 … 6=토", () => {
    expect(weekdayKst("2026-12-06")).toBe(0);
    expect(weekdayKst("2026-12-09")).toBe(3);
    expect(weekdayKst("2026-12-12")).toBe(6);
  });
});

describe("§3 seasonOfKst", () => {
  it.each([
    ["2026-12-01", "winter"],
    ["2027-01-15", "winter"],
    ["2027-02-28", "winter"],
    ["2027-03-01", "spring"],
    ["2027-05-31", "spring"],
    ["2027-06-01", "summer"],
    ["2027-08-31", "summer"],
    ["2027-09-01", "fall"],
    ["2027-11-30", "fall"],
  ] as const)("§3 %s → %s", (ymd, season) => {
    expect(seasonOfKst(ymd)).toBe(season);
  });
});
