import { describe, expect, it } from "vitest";
import { stripUrl } from "@/components/WebAnalytics";

/** SPEC §8.12 LOG-1: 외부 분석 도구에는 경로만 보낸다(쿼리·해시에 토큰·공유 값이 들어 있을 수 있다). */
describe("§8.12 Vercel Web Analytics", () => {
  it("LOG-1 쿼리와 해시를 지우고 경로만 남긴다", () => {
    expect(stripUrl({ type: "pageview", url: "https://thewishpin.vercel.app/reset-password#token_hash=abc" }).url).toBe(
      "https://thewishpin.vercel.app/reset-password",
    );
    expect(stripUrl({ type: "pageview", url: "https://thewishpin.vercel.app/saved?shared=%EC%83%81%EC%9D%98" }).url).toBe(
      "https://thewishpin.vercel.app/saved",
    );
  });
});
