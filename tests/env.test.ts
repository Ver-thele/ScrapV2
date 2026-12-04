import { describe, expect, it } from "vitest";
import { extractorMode, parseEnv } from "@/lib/env";

const supa = {
  SUPABASE_URL: "https://example.supabase.co",
  SUPABASE_SERVICE_ROLE_KEY: "test-service-key",
};

describe("env 검증", () => {
  it("STORE 기본값은 supabase이고, URL·키가 없으면 오류", () => {
    expect(() => parseEnv({})).toThrow(/SUPABASE_URL/);
  });

  it("오류 문장에 키 값을 넣지 않는다", () => {
    try {
      parseEnv({ STORE: "supabase", SUPABASE_URL: "not-a-url", SUPABASE_SERVICE_ROLE_KEY: "secret-value-123" });
      expect.unreachable();
    } catch (e) {
      expect(String(e)).not.toContain("secret-value-123");
    }
  });

  it("STORE=memory면 Supabase 값 없이 통과", () => {
    const env = parseEnv({ STORE: "memory" });
    expect(env.STORE).toBe("memory");
  });

  it("분석 횟수 제한 기본값 40 / 400, 문자열 숫자를 받는다", () => {
    expect(parseEnv({ STORE: "memory" })).toMatchObject({ LIMIT_PER_DEVICE: 40, LIMIT_GLOBAL: 400 });
    expect(parseEnv({ STORE: "memory", LIMIT_PER_DEVICE: "5", LIMIT_GLOBAL: "50" })).toMatchObject({
      LIMIT_PER_DEVICE: 5,
      LIMIT_GLOBAL: 50,
    });
  });

  it("빈 문자열은 없는 값으로 본다", () => {
    const env = parseEnv({ STORE: "memory", ANTHROPIC_API_KEY: "", NEXT_PUBLIC_IOS_SHORTCUT_URL: "" });
    expect(env.ANTHROPIC_API_KEY).toBeUndefined();
    expect(env.NEXT_PUBLIC_IOS_SHORTCUT_URL).toBeUndefined();
  });

  it.each([
    "https://example.supabase.co/rest/v1/",
    "https://example.supabase.co/rest/v1",
    "https://example.supabase.co/",
    " https://example.supabase.co ",
  ])("SUPABASE_URL에 경로가 붙어 있어도 프로젝트 주소만 쓴다 (%s)", (url) => {
    expect(parseEnv({ STORE: "supabase", ...supa, SUPABASE_URL: url }).SUPABASE_URL).toBe(
      "https://example.supabase.co",
    );
  });

  it("STORE=supabase + URL·키가 있으면 통과", () => {
    expect(parseEnv({ STORE: "supabase", ...supa }).STORE).toBe("supabase");
  });
});

describe("§2 Mock first: 분석 모드", () => {
  it("§2 키가 없으면 mock", () => {
    expect(extractorMode(parseEnv({ STORE: "memory" }))).toBe("mock");
  });
  it("§2 키가 있어도 EXTRACTOR=mock이면 mock", () => {
    expect(extractorMode(parseEnv({ STORE: "memory", ANTHROPIC_API_KEY: "k", EXTRACTOR: "mock" }))).toBe("mock");
  });
  it("§2 키가 있으면 real", () => {
    expect(extractorMode(parseEnv({ STORE: "memory", ANTHROPIC_API_KEY: "k" }))).toBe("real");
  });
});
