import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import type { Product } from "@/domain/product";
import { buildCleanupCards, buildScheduleAlerts } from "@/lib/alerts";
import { recommendForEvent } from "@/lib/recommend";
import { findOccasion, parseEvent } from "@/lib/schedule";
import { createAlertService } from "@/server/alerts/service";
import { UserInputError } from "@/server/products/service";
import { createMemoryRepo } from "@/server/repo/memory";
import { buildFixtures } from "../helpers/fixtures";

/**
 * 이전 pulse-team tests/b/b-features.test.ts 이식. 기대값은 그대로 두고 부르는 곳만 새 모듈로 바꿨다.
 * 기준 시각은 로컬 시간대 API(new Date(y, m, d)) 대신 KST를 명시한 ISO로 쓴다(TZ=UTC에서 돈다).
 */

// 2026-12-03은 목요일
const TODAY = new Date("2026-12-03T10:00:00+09:00");

describe("SCH-1 일정 문장 해석", () => {
  it.each([
    ["다음주 수요일 결혼식", "2026-12-09", "결혼식"],
    ["이번주 토요일 데이트", "2026-12-05", "데이트"],
    ["다다음주 월요일 면접", "2026-12-14", "면접"],
    ["수요일에 회의", "2026-12-09", "회의"],
    ["목요일 운동", "2026-12-03", "운동"],
    ["12월 20일 송년회", "2026-12-20", "송년회"],
    ["1월 5일 여행", "2027-01-05", "여행"],
    ["3일 뒤 소개팅", "2026-12-06", "소개팅"],
    ["2주 후 출장", "2026-12-17", "출장"],
    ["내일 미팅", "2026-12-04", "미팅"],
    ["2027-02-14 데이트", "2027-02-14", "데이트"],
  ])("SCH-1 %s → %s", (text, date, title) => {
    const r = parseEvent(text, TODAY);
    expect(r.date).toBe(date);
    expect(r.title).toBe(title);
  });

  it("SCH-1 날짜가 없으면 null, 행사 종류는 키워드로", () => {
    expect(parseEvent("친구 결혼식", TODAY).date).toBeNull();
    expect(findOccasion("다음주 하객룩")?.label).toBe("결혼식");
    expect(findOccasion("그냥 약속")).toBeNull();
  });
});

describe("SCH-3 사기 좋은 저장 상품 추천", () => {
  const products = buildFixtures(TODAY);

  it("SCH-3 겨울 결혼식: 결정 대기 + 겨울 + 결혼식/격식에 맞는 상품만, 점수순", () => {
    const recs = recommendForEvent(products, { date: "2026-12-09", occasion: findOccasion("결혼식") }, TODAY);
    expect(recs.length).toBeGreaterThan(0);
    for (const { product: p } of recs) {
      expect(p.status).toBe("saved");
      expect(p.attributes.season).toContain("winter");
      expect(
        p.attributes.style_tags.includes("결혼식") ||
          p.attributes.style_tags.includes("클래식") ||
          ["formal", "smart_casual"].includes(p.attributes.formality!),
      ).toBe(true);
    }
    // 겨울 + 결혼식 태그 + 격식 + 무조건 살 것 + 일정 전 할인 종료인 두 상품이 공동 1등
    expect(recs.slice(0, 2).map((r) => r.product.name).sort()).toEqual(["더비 구두", "울 블렌드 싱글 코트"]);
    expect(recs.map((r) => r.score)).toEqual([...recs.map((r) => r.score)].sort((a, b) => b - a));
  });

  it("SCH-3 산/포기한 상품은 추천하지 않는다", () => {
    const coat = products.find((p) => p.name === "울 블렌드 싱글 코트")!;
    const changed: Product[] = products.map((p) => (p.id === coat.id ? { ...p, status: "purchased" } : p));
    const recs = recommendForEvent(changed, { date: "2026-12-09", occasion: findOccasion("결혼식") }, TODAY);
    expect(recs.some((r) => r.product.id === coat.id)).toBe(false);
  });
});

describe("SCH-4 일정 저장과 알림", () => {
  async function setup() {
    const repo = createMemoryRepo();
    const d = randomUUID();
    await repo.devices.ensure(d);
    return { repo, d, service: createAlertService({ repo, now: () => TODAY }) };
  }

  it("SCH-4 일정 7일 전부터 due, 지난 일정은 빠진다", async () => {
    const { repo, d, service } = await setup();
    const soon = await service.addTrigger(d, "다음주 수요일 결혼식");
    expect(soon.date).toBe("2026-12-09");
    expect(soon.notifyOn).toBe("2026-12-02");
    const far = await service.addTrigger(d, "12월 20일 송년회");
    expect(far.notifyOn).toBe("2026-12-13");

    const alerts = buildScheduleAlerts(await repo.triggers.list(d), buildFixtures(TODAY), TODAY);
    expect(alerts.map((a) => [a.trigger.title, a.due, a.daysLeft])).toEqual([
      ["결혼식", true, 6],
      ["송년회", false, 17],
    ]);
    expect(alerts[0]!.headline).toBe("12월 9일 (수) 결혼식까지 6일 남았어요");

    const after = buildScheduleAlerts(await repo.triggers.list(d), [], new Date("2026-12-10T09:00:00+09:00"));
    expect(after.map((a) => a.trigger.title)).toEqual(["송년회"]);
  });

  it("SCH-1·SCH-4 날짜 직접 지정, 잘못된 입력은 거부, 확인/삭제", async () => {
    const { repo, d, service } = await setup();
    const t = await service.addTrigger(d, "친구 결혼식", "2026-12-24");
    expect(t.date).toBe("2026-12-24");
    await expect(service.addTrigger(d, "친구 결혼식")).rejects.toBeInstanceOf(UserInputError);
    await expect(service.addTrigger(d, "어제 결혼식", "2026-12-01")).rejects.toThrow("지난 날짜");
    expect((await service.setTriggerDismissed(d, t.id, true)).dismissed).toBe(true);
    await service.removeTrigger(d, t.id);
    expect(await repo.triggers.list(d)).toEqual([]);
  });
});

describe("CLN-1 정리 카드", () => {
  it("CLN-1 할인이 24시간 안에 끝나는 결정 대기 상품만, 임박순", () => {
    const now = TODAY;
    const fx = buildFixtures(now).map((p) => ({ ...p, mustBuy: false })); // 무조건 살 것 우선은 alerts.test에서 따로 본다
    const hour = 3_600_000;
    const set = (name: string, hours: number) => {
      const p = fx.find((x) => x.name === name)!;
      p.discount = { ...p.discount, endsAt: new Date(now.getTime() + hours * hour).toISOString() };
      return p;
    };
    set("원턱 슬랙스", 5);
    set("페니 로퍼", 2);
    const dropped = set("카고 조거 팬츠", 1); // 포기 상태라 제외

    const cards = buildCleanupCards(fx, now);
    const names = cards.map((p) => p.name);
    expect(names.slice(0, 2)).toEqual(["페니 로퍼", "원턱 슬랙스"]);
    expect(names).not.toContain(dropped.name);
    for (const p of cards) {
      const ms = Date.parse(p.discount.endsAt!) - now.getTime();
      expect(ms).toBeGreaterThan(0);
      expect(ms).toBeLessThanOrEqual(24 * hour);
      expect(p.status).toBe("saved");
    }

    // 스와이프 결과 반영 후 카드에서 빠진다
    const decided = fx.map((p) => (p.id === cards[0]!.id ? { ...p, status: "purchased" as const } : p));
    expect(buildCleanupCards(decided, now).map((p) => p.name)).not.toContain("페니 로퍼");
  });
});
