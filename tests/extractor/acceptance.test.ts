// 이전 tests/a/acceptance.test.ts의 분석 부분(분류·mock 추가). 저장소 부분은 tests/repo/*, tests/products/*로 옮겼다.
import { describe, expect, it } from "vitest";
import { CATEGORY_TREE, ExtractedProductSchema } from "@/domain/product";
import { classify } from "@/server/extractor/classifier";
import { createMockExtractor } from "@/server/extractor/mockExtractor";

const NOW = new Date("2026-11-30T00:00:00.000Z");
const extractor = createMockExtractor(() => NOW);

describe("분류", () => {
  it.each([
    ["오버사이즈 램스울 니트", "상의", "니트"],
    ["베이직 반팔 티셔츠", "상의", "티셔츠"],
    ["옥스포드 셔츠", "상의", "셔츠"],
    ["브이넥 울 가디건", "아우터", "가디건"],
    ["더비 구두", "신발", "구두"],
    ["에어포스 스니커즈", "신발", "스니커즈"],
    ["알 수 없는 물건", "기타", "기타"],
  ])("%s → %s>%s", (name, main, sub) => {
    expect(classify(name)).toEqual({ main, sub });
  });
  it("분류 결과는 항상 분류표 안에 있다", async () => {
    for (let i = 0; i < 30; i++) {
      const p = await extractor.extractFromLink(`https://www.musinsa.com/products/${i}`);
      expect((CATEGORY_TREE[p.category!.main] as readonly string[]).includes(p.category!.sub)).toBe(true);
    }
  });
});

describe("추가(링크/스크린샷) — mock 분석", () => {
  it("링크를 분석하면 스키마를 통과한다", async () => {
    const p = await extractor.extractFromLink("https://www.musinsa.com/products/12345");
    expect(() => ExtractedProductSchema.parse(p)).not.toThrow();
    expect(p.source).toBe("musinsa");
  });
  it("같은 링크는 같은 결과", async () => {
    const url = "https://www.29cm.co.kr/products/999";
    expect(await extractor.extractFromLink(url)).toEqual(await extractor.extractFromLink(url));
  });
  it("잘못된 URL은 거부한다", async () => {
    await expect(extractor.extractFromLink("not a url")).rejects.toThrow();
  });
  it("스크린샷으로 추가할 수 있다 (URL 없음)", async () => {
    const p = await extractor.extractFromScreenshot({ filename: "a.png", mimeType: "image/png", data: new Uint8Array([1, 2, 3]) });
    expect(p.source).toBe("screenshot");
    expect(p.url).toBeNull();
    expect(() => ExtractedProductSchema.parse(p)).not.toThrow();
  });
});
