import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import type { Trigger } from "@/domain/alert";
import { buildCleanupCards, buildMustBuyAlerts, buildScheduleAlerts, mustBuyAlertFor } from "@/lib/alerts";
import { endOfDayKst } from "@/lib/kst";
import { recommendForEvent } from "@/lib/recommend";
import { findOccasion, parseEvent, savedText } from "@/lib/schedule";
import { createAlertService } from "@/server/alerts/service";
import { createMemoryRepo } from "@/server/repo/memory";
import { buildFixtures } from "../helpers/fixtures";

/**
 * SPEC §3: 테스트는 TZ=UTC에서 돈다. KST 자정 = UTC 15:00.
 * UTC 14:59:59 = KST 12월 3일(목) 23:59:59 / UTC 15:00:00 = KST 12월 4일(금) 00:00:00.
 */
const BEFORE = new Date("2026-12-03T14:59:59Z");
const AFTER = new Date("2026-12-03T15:00:00Z");

it("§3 테스트 프로세스는 TZ=UTC다(서버와 같은 조건)", () => {
  expect(process.env.TZ).toBe("UTC");
  expect(new Date("2026-12-03T15:00:00Z").getHours()).toBe(15);
});

describe("SCH-1 KST 자정 경계에서 '오늘'이 바뀐다", () => {
  it.each([
    ["오늘 회의", "2026-12-03", "2026-12-04"],
    ["내일 미팅", "2026-12-04", "2026-12-05"],
    ["모레 데이트", "2026-12-05", "2026-12-06"],
    ["3일 뒤 소개팅", "2026-12-06", "2026-12-07"],
    // 목요일 → 금요일로 넘어가도 "다음주 수요일"은 같은 주 기준이라 그대로
    ["다음주 수요일 결혼식", "2026-12-09", "2026-12-09"],
    // "목요일"은 오늘 포함 가장 가까운 목요일: 목요일 밤엔 오늘, 금요일 0시엔 다음 주 목요일
    ["목요일 운동", "2026-12-03", "2026-12-10"],
  ])("SCH-1 %s: UTC 14:59 → %s, UTC 15:00 → %s", (text, before, after) => {
    expect(parseEvent(text, BEFORE).date).toBe(before);
    expect(parseEvent(text, AFTER).date).toBe(after);
  });

  it("SCH-1 '12월 3일'은 KST 12월 3일 밤엔 올해, 12월 4일 0시엔 지났으니 내년", () => {
    expect(parseEvent("12월 3일 모임", BEFORE).date).toBe("2026-12-03");
    expect(parseEvent("12월 3일 모임", AFTER).date).toBe("2027-12-03");
  });

  it("SCH-1 일요일 밤(UTC 일요일 14:59)에 '이번주 월요일'은 그 주 월요일, 월요일 0시엔 새 주", () => {
    const sunNight = new Date("2026-12-06T14:59:59Z"); // KST 12월 6일(일) 23:59:59
    const monMidnight = new Date("2026-12-06T15:00:00Z"); // KST 12월 7일(월) 00:00
    expect(parseEvent("이번주 월요일 출근", sunNight).date).toBe("2026-11-30");
    expect(parseEvent("이번주 월요일 출근", monMidnight).date).toBe("2026-12-07");
  });

  it("SCH-1 없는 날짜(2월 30일, 2026-02-31)는 못 읽은 것으로 본다(날짜 선택칸을 쓴다)", () => {
    expect(parseEvent("2월 30일 여행", BEFORE).date).toBeNull();
    expect(parseEvent("2026-02-31 여행", BEFORE).date).toBeNull();
  });

  it("SCH-2 저장 확인 문장: '12월 9일 (수) 결혼식으로 저장했어요', 받침 없으면 '로'", () => {
    expect(savedText("결혼식", "2026-12-09")).toBe("12월 9일 (수) 결혼식으로 저장했어요");
    expect(savedText("캠핑 가기", "2026-12-12")).toBe("12월 12일 (토) 캠핑 가기로 저장했어요");
    expect(savedText("홈파티", "2026-12-24")).toBe("12월 24일 (목) 홈파티로 저장했어요");
    expect(savedText("MT", "2026-12-24")).toBe("12월 24일 (목) MT(으)로 저장했어요");
  });
});

describe("SCH-1·SCH-4 지난 날짜 거절과 due는 KST 날짜로", () => {
  async function serviceAt(now: Date) {
    const repo = createMemoryRepo();
    const d = randomUUID();
    await repo.devices.ensure(d);
    return { d, repo, service: createAlertService({ repo, now: () => now }) };
  }

  it("SCH-1 UTC 14:59엔 12월 3일 일정을 받고, UTC 15:00엔 '이미 지난 날짜예요'", async () => {
    const a = await serviceAt(BEFORE);
    expect((await a.service.addTrigger(a.d, "친구 생일", "2026-12-03")).date).toBe("2026-12-03");
    const b = await serviceAt(AFTER);
    await expect(b.service.addTrigger(b.d, "친구 생일", "2026-12-03")).rejects.toThrow("이미 지난 날짜예요");
  });

  it("SCH-4 notifyOn = 12월 4일인 일정은 UTC 14:59엔 예정, UTC 15:00엔 지금 볼 알림", () => {
    const t: Trigger = {
      id: "t1",
      text: "12월 11일 결혼식",
      title: "결혼식",
      date: "2026-12-11",
      notifyOn: "2026-12-04",
      dismissed: false,
      createdAt: "2026-12-01T00:00:00.000Z",
    };
    expect(buildScheduleAlerts([t], [], BEFORE)[0]).toMatchObject({ due: false, daysLeft: 8 });
    expect(buildScheduleAlerts([t], [], AFTER)[0]).toMatchObject({ due: true, daysLeft: 7 });
  });

  it("SCH-4 오늘 일정은 KST 자정까지 보이고 자정이 지나면 빠진다", () => {
    const t: Trigger = {
      id: "t1",
      text: "오늘 결혼식",
      title: "결혼식",
      date: "2026-12-03",
      notifyOn: "2026-11-26",
      dismissed: false,
      createdAt: "2026-12-01T00:00:00.000Z",
    };
    expect(buildScheduleAlerts([t], [], BEFORE)[0]?.headline).toBe("12월 3일 (목) 결혼식까지 오늘이에요");
    expect(buildScheduleAlerts([t], [], AFTER)).toEqual([]);
  });
});

describe("MB-3·CLN-1·SCH-3 KST 경계", () => {
  const base = buildFixtures(BEFORE).find((p) => p.name === "울 블렌드 싱글 코트")!; // 결정 대기 + 무조건 살 것 + 할인 중

  it("MB-3 12월 7일 종료: KST 12월 3일엔 4일 남아 (b), 12월 4일 0시엔 3일 남아 (a)", () => {
    const p = { ...base, discount: { ...base.discount, endsAt: endOfDayKst("2026-12-07") } };
    expect(mustBuyAlertFor(p, BEFORE)).toMatchObject({ reason: "b", key: `mustbuy:${p.id}:b:2026-12-07` });
    expect(mustBuyAlertFor(p, AFTER)).toMatchObject({ reason: "a", key: `mustbuy:${p.id}:a:2026-12-07`, text: "할인 3일 후 종료" });
  });

  it("MB-3 종료 시각이 23:59:59 KST(= UTC 14:59:59)면 종료일은 그 KST 날짜다(UTC 날짜가 아니다)", () => {
    const p = { ...base, discount: { ...base.discount, endsAt: endOfDayKst("2026-12-04") } };
    expect(p.discount.endsAt).toBe("2026-12-04T14:59:59.000Z");
    expect(mustBuyAlertFor(p, AFTER)).toMatchObject({ endsOn: "2026-12-04", text: "할인 오늘 종료" });
  });

  it("MB-3 할인이 끝나면 알림에서 빠지고 '할인 소식을 기다리는 중'으로 간다", () => {
    const p = { ...base, discount: { ...base.discount, endsAt: endOfDayKst("2026-12-03") } };
    expect(buildMustBuyAlerts([p], new Set(), BEFORE).active).toHaveLength(1);
    const after = buildMustBuyAlerts([p], new Set(), AFTER);
    expect(after.active).toEqual([]);
    expect(after.waiting.map((x) => x.id)).toEqual([p.id]);
  });

  it("CLN-1 오늘 종료(23:59:59 KST)로 넣은 상품은 24시간 이내부터 정리 카드, 자정이 지나면 빠진다", () => {
    const p = { ...base, discount: { ...base.discount, endsAt: endOfDayKst("2026-12-04") } };
    expect(buildCleanupCards([p], AFTER).map((x) => x.id)).toEqual([p.id]); // 23시간 59분 남음
    expect(buildCleanupCards([p], BEFORE).map((x) => x.id)).toEqual([p.id]); // 정확히 24시간 = 이내
    expect(buildCleanupCards([p], new Date("2026-12-03T14:59:58Z"))).toEqual([]); // 24시간 1초 = 밖
    expect(buildCleanupCards([p], new Date("2026-12-04T15:00:00Z"))).toEqual([]); // 끝남
  });

  it("SCH-3 '일정 전에 할인 종료'는 일정 날 23:59:59 KST 기준", () => {
    const wedding = findOccasion("결혼식");
    const endsSameDay = { ...base, discount: { ...base.discount, endsAt: endOfDayKst("2026-12-09") } };
    const endsDayBefore = { ...base, discount: { ...base.discount, endsAt: endOfDayKst("2026-12-08") } };
    // 같은 날 23:59:59에 끝나면 일정 끝보다 이르지 않다
    expect(recommendForEvent([endsSameDay], { date: "2026-12-09", occasion: wedding }, BEFORE)[0]!.reasons).toContain("할인 중");
    expect(recommendForEvent([endsDayBefore], { date: "2026-12-09", occasion: wedding }, BEFORE)[0]!.reasons).toContain(
      "일정 전에 할인 종료",
    );
  });
});
