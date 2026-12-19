// SPEC §6 "바꾸는 점" — 이식한 분석기 위에 더한 동작.
import { describe, expect, it } from "vitest";
import type { LlmProduct, ProductLlm } from "@/server/extractor/llm";
import { createClaudeLlm, EXTRACT_SYSTEM_PROMPT, LLM_MAX_RETRIES, LLM_TIMEOUT_MS, WEB_FETCH_MAX_TURNS } from "@/server/extractor/llm";
import { createMockExtractor } from "@/server/extractor/mockExtractor";
import { createRealExtractor } from "@/server/extractor/realExtractor";
import { sourceOfUrl } from "@/server/extractor/source";

const NOW = new Date("2026-11-30T03:00:00.000Z");

const llmResult = (over: Partial<LlmProduct> = {}): LlmProduct => ({
  isProductPage: true,
  name: "울 코트",
  brand: "브랜드",
  price: 199000,
  originalPrice: null,
  discountEndsOn: null,
  imageUrl: null,
  mainCategory: "아우터",
  subCategory: "코트",
  seasons: [],
  color: null,
  formality: null,
  styleTags: [],
  ...over,
});
const llm: ProductLlm = { extract: async () => llmResult() };
const page = async (url: string) => ({ finalUrl: url, html: "<title>울 코트</title>" + "본문 ".repeat(200) });

describe("§6 W컨셉", () => {
  it.each([
    "https://www.wconcept.co.kr/Product/301234567",
    "https://m.wconcept.co.kr/Product/301234567",
    "https://wconcept.co.kr/Product/1",
  ])("§6 %s → source=wconcept (실제 분석기)", async (url) => {
    const ex = createRealExtractor({ llm, fetchPage: page, now: () => NOW });
    expect((await ex.extractFromLink(url)).source).toBe("wconcept");
  });

  it("§6 wconcept 도메인은 mock 분석기에서도 source=wconcept", async () => {
    const ex = createMockExtractor(() => NOW);
    expect((await ex.extractFromLink("https://www.wconcept.co.kr/Product/1")).source).toBe("wconcept");
  });

  it("§6 비슷한 다른 도메인은 wconcept가 아니다", async () => {
    const ex = createRealExtractor({ llm, fetchPage: page, now: () => NOW });
    expect((await ex.extractFromLink("https://notwconcept.co.kr.example.com/p/1")).source).toBe("other");
  });
});

describe("§5 M8 분석 프롬프트의 분류표", () => {
  it("M8 새 대분류·소분류가 프롬프트에 들어간다", () => {
    expect(EXTRACT_SYSTEM_PROMPT).toContain("반려동물: 사료/간식, 용품, 기타");
    expect(EXTRACT_SYSTEM_PROMPT).toContain("유아·출산: 기저귀/위생, 의류, 장난감/용품, 기타");
    expect(EXTRACT_SYSTEM_PROMPT).toContain("언더웨어·홈웨어: 속옷, 잠옷/홈웨어, 양말");
  });
  it("M8 대분류는 맞는데 소분류가 없으면 '<대분류> > 기타'를 쓰라고 한다", () => {
    expect(EXTRACT_SYSTEM_PROMPT).toMatch(/<main> > 기타/);
  });
});

describe("§5 M8 출처 쿠팡·네이버", () => {
  it.each([
    ["https://www.coupang.com/vp/products/123", "coupang"],
    ["https://m.coupang.com/vm/products/123", "coupang"],
    ["https://link.coupang.com/a/abc", "coupang"],
    ["https://coupa.ng/abc", "coupang"],
    ["https://smartstore.naver.com/shop/products/1", "naver"],
    ["https://m.smartstore.naver.com/shop/products/1", "naver"],
    ["https://brand.naver.com/shop/products/1", "naver"],
    ["https://shopping.naver.com/window-products/1", "naver"],
    ["https://shoppinglive.naver.com/lives/1", "naver"],
    ["https://www.musinsa.com/products/1", "musinsa"],
    ["https://www.29cm.co.kr/products/1", "29cm"],
    ["https://blog.naver.com/someone/1", "other"],
    ["https://notcoupang.com/p/1", "other"],
  ])("M8 %s → source=%s", (url, source) => {
    expect(sourceOfUrl(url)).toBe(source);
  });

  it("M8 잘못된 주소는 other", () => {
    expect(sourceOfUrl("not a url")).toBe("other");
  });

  it("M8 안드로이드 앱이 읽은 쿠팡 페이지는 도착 주소로 source=coupang (실제 분석기)", async () => {
    const ex = createRealExtractor({ llm, now: () => NOW });
    const p = await ex.extractFromPage({
      url: "https://link.coupang.com/a/abc",
      finalUrl: "https://m.coupang.com/vm/products/1",
      html: "<title>울 코트</title>" + "본문 ".repeat(200),
    });
    expect(p.source).toBe("coupang");
  });

  it("M8 mock 분석기도 같은 규칙으로 출처를 정한다", async () => {
    const ex = createMockExtractor(() => NOW);
    expect((await ex.extractFromLink("https://smartstore.naver.com/shop/products/1")).source).toBe("naver");
  });
});

describe("§6 모델 호출 한도", () => {
  it("§6 모델 호출 타임아웃 60초, 최악 시간이 maxDuration 300초 안", () => {
    expect(LLM_TIMEOUT_MS).toBe(60_000);
    expect(WEB_FETCH_MAX_TURNS).toBe(3);
    // 한 번 호출은 재시도 1회, web_fetch 턴은 재시도 없음
    expect(LLM_TIMEOUT_MS * (1 + LLM_MAX_RETRIES)).toBeLessThanOrEqual(300_000);
    expect(LLM_TIMEOUT_MS * WEB_FETCH_MAX_TURNS + 17_000).toBeLessThan(300_000);
  });

  it("§6 web_fetch 이어 받기(pause_turn)는 최대 3턴, 넘으면 안내 문장", async () => {
    let calls = 0;
    const fakeClient = {
      beta: {
        messages: {
          create: async () => {
            calls += 1;
            return { stop_reason: "pause_turn", content: [] };
          },
        },
      },
    };
    const claude = createClaudeLlm("k", { client: fakeClient as never });
    await expect(claude.extractFromUrl!({ url: "https://www.musinsa.com/products/1", today: "2026-11-30" })).rejects.toThrow(
      "시간이 너무 오래",
    );
    expect(calls).toBe(3);
  });

  it("§6 3턴 안에 끝나면 결과를 돌려준다", async () => {
    let calls = 0;
    const fakeClient = {
      beta: {
        messages: {
          create: async () => {
            calls += 1;
            if (calls < 3) return { stop_reason: "pause_turn", content: [] };
            return { stop_reason: "end_turn", content: [{ type: "text", text: JSON.stringify({ ...llmResult(), imageBox: null }) }] };
          },
        },
      },
    };
    const claude = createClaudeLlm("k", { client: fakeClient as never });
    const r = await claude.extractFromUrl!({ url: "https://www.musinsa.com/products/1", today: "2026-11-30" });
    expect(r.name).toBe("울 코트");
    expect(calls).toBe(3);
  });
});

describe("EXT-2 옷이 아닌 상품도 담는다", () => {
  function capturingClient(result: LlmProduct) {
    const requests: { model: string; system: string }[] = [];
    const client = {
      beta: {
        messages: {
          create: async (req: { model: string; system: string }) => {
            requests.push(req);
            return { stop_reason: "end_turn", content: [{ type: "text", text: JSON.stringify({ ...result, imageBox: null }) }] };
          },
        },
      },
    };
    return { client, requests };
  }

  it("EXT-2 시스템 프롬프트가 옷·패션 상품만으로 제한하지 않고, 옷이 아니면 기타 > 기타로 두게 한다", async () => {
    const { client, requests } = capturingClient(llmResult());
    await createClaudeLlm("k", { client: client as never }).extract({ text: "x", today: "2026-11-30" });
    expect(requests[0]!.system).not.toMatch(/ONE clothing\/fashion product/);
    expect(requests[0]!.system).toMatch(/any kind/);
    expect(requests[0]!.system).toMatch(/기타 > 기타/);
  });

  it("EXT-2 단백질 파우더 같은 상품도 기타 > 기타로 계약을 만족한다", async () => {
    const food: ProductLlm = {
      extract: async () =>
        llmResult({ name: "분리대두단백질 흑임자맛 1.2kg", mainCategory: "기타", subCategory: "기타", seasons: [], formality: null }),
    };
    const ex = createRealExtractor({ llm: food, fetchPage: page, now: () => NOW });
    const r = await ex.extractFromPage({ url: "https://www.coupang.com/vp/products/1", finalUrl: "https://www.coupang.com/vp/products/1", html: "<title>단백질</title>" + "본문 ".repeat(200) });
    expect(r.category).toEqual({ main: "기타", sub: "기타" });
    expect(r.name).toContain("단백질");
  });
});

describe("EXT-3 분석 속도", () => {
  it("EXT-3 링크·스크린샷·웹 페치 분석은 claude-sonnet-5-5를 쓴다", async () => {
    const models: string[] = [];
    const client = {
      beta: {
        messages: {
          create: async (req: { model: string }) => {
            models.push(req.model);
            return { stop_reason: "end_turn", content: [{ type: "text", text: JSON.stringify({ ...llmResult(), imageBox: null }) }] };
          },
        },
      },
    };
    const claude = createClaudeLlm("k", { client: client as never });
    await claude.extract({ text: "x", today: "2026-11-30" });
    await claude.extractFromUrl!({ url: "https://www.musinsa.com/products/1", today: "2026-11-30" });
    expect(models).toEqual(["claude-sonnet-5-5", "claude-sonnet-5-5"]);
  });
});
