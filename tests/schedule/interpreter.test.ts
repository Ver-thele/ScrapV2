import { describe, expect, it, vi } from "vitest";
import type Anthropic from "@anthropic-ai/sdk";
import {
  createHaikuInterpreter,
  createRuleInterpreter,
  HAIKU_MODEL,
  pickScheduleInterpreter,
} from "@/server/schedule/interpreter";

// KST 12월 3일(목) 19:00
const NOW = new Date("2026-12-03T10:00:00Z");

/** messages.create만 흉내 내는 가짜 클라이언트. */
function fakeClient(reply: unknown | Error) {
  const create = vi.fn(async () => {
    if (reply instanceof Error) throw reply;
    return { stop_reason: "end_turn", content: [{ type: "text", text: JSON.stringify(reply) }] };
  });
  return { client: { messages: { create } } as unknown as Anthropic, create };
}

describe("SCH-1 Haiku 일정 해석", () => {
  it("SCH-1 Haiku가 읽은 날짜·제목·필요한 물건을 그대로 쓴다", async () => {
    const { client, create } = fakeClient({
      date: "2026-12-12",
      title: "캠핑",
      occasion: "캠핑",
      categories: [{ main: "취미·스포츠", sub: "캠핑/아웃도어" }, { main: "아우터", sub: "패딩" }],
      keywords: ["텐트", "랜턴", "침낭"],
      formality: ["casual"],
      styleTags: ["아웃도어"],
    });
    const out = await createHaikuInterpreter("k", { client }).interpret("다음주 토요일 캠핑", NOW);
    expect(out).toEqual({
      date: "2026-12-12",
      title: "캠핑",
      interpretation: {
        occasion: "캠핑",
        categories: [{ main: "취미·스포츠", sub: "캠핑/아웃도어" }, { main: "아우터", sub: "패딩" }],
        keywords: ["텐트", "랜턴", "침낭"],
        formality: ["casual"],
        styleTags: ["아웃도어"],
      },
    });
    const args = (create.mock.calls[0] as unknown as [Record<string, unknown>])[0];
    expect(args.model).toBe(HAIKU_MODEL);
    expect(HAIKU_MODEL).toBe("claude-haiku-5-5");
    // 오늘(KST)과 요일을 알려 준다. 원문은 신뢰하지 않는 데이터로 감싼다
    expect(JSON.stringify(args.messages)).toContain("2026-12-03");
    expect(JSON.stringify(args.messages)).toContain("다음주 토요일 캠핑");
  });

  it("SCH-1 분류표에 없는 소분류는 null, 없는 대분류는 버린다, 형식이 틀린 날짜는 규칙으로 다시 읽는다", async () => {
    const { client } = fakeClient({
      date: "12월 12일",
      title: "캠핑",
      occasion: null,
      categories: [{ main: "취미·스포츠", sub: "텐트" }, { main: "자동차", sub: null }],
      keywords: [],
      formality: [],
      styleTags: [],
    });
    const out = await createHaikuInterpreter("k", { client }).interpret("다음주 토요일 캠핑", NOW);
    expect(out.date).toBe("2026-12-12"); // 규칙 파서가 읽은 날짜
    expect(out.interpretation.categories).toEqual([{ main: "취미·스포츠", sub: null }]);
  });

  it("SCH-1 호출이 실패하면 규칙 파서로 해석한다", async () => {
    const { client } = fakeClient(new Error("down"));
    const out = await createHaikuInterpreter("k", { client }).interpret("다음주 수요일 결혼식", NOW);
    expect(out.date).toBe("2026-12-09");
    expect(out.title).toBe("결혼식");
    expect(out.interpretation.occasion).toBe("결혼식");
    expect(out.interpretation.formality).toEqual(["formal", "smart_casual"]);
  });

  it("SCH-1 Haiku가 날짜를 못 찾으면 null(화면에서 날짜를 고르게 한다)", async () => {
    const { client } = fakeClient({ date: null, title: "엄마 생신", occasion: "생일", categories: [], keywords: ["선물"], formality: [], styleTags: [] });
    const out = await createHaikuInterpreter("k", { client }).interpret("엄마 생신", NOW);
    expect(out.date).toBeNull();
    expect(out.title).toBe("엄마 생신");
  });

  it("SCH-1 키가 없거나 EXTRACTOR=mock이면 규칙 파서", () => {
    expect(pickScheduleInterpreter({}).mode).toBe("rules");
    expect(pickScheduleInterpreter({ ANTHROPIC_API_KEY: "k", EXTRACTOR: "mock" }).mode).toBe("rules");
    expect(pickScheduleInterpreter({ ANTHROPIC_API_KEY: "k" }).mode).toBe("haiku");
  });

  it("SCH-1 규칙 파서: 행사가 없으면 빈 해석", async () => {
    const out = await createRuleInterpreter().interpret("내일 장보기", NOW);
    expect(out.date).toBe("2026-12-04");
    expect(out.interpretation).toEqual({ occasion: null, categories: [], keywords: [], formality: [], styleTags: [] });
  });
});
