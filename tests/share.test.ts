import { describe, expect, it } from "vitest";
import { pickSharedUrl } from "../src/app/share/pickSharedUrl";

describe("pickSharedUrl", () => {
  it("url 필드를 그대로 쓴다", () => {
    expect(pickSharedUrl({ url: "https://a.com/p/1" })).toBe("https://a.com/p/1");
  });

  it("text 안의 주소만 골라내고 쿼리는 유지한다", () => {
    expect(
      pickSharedUrl({ url: "", text: "니트 가디건\nhttps://www.musinsa.com/products/123?utm=x&b=2 지금 확인" }),
    ).toBe("https://www.musinsa.com/products/123?utm=x&b=2");
  });

  it("주소 끝의 문장부호는 뗀다", () => {
    expect(pickSharedUrl({ text: "링크: https://29cm.co.kr/p/9." })).toBe("https://29cm.co.kr/p/9");
  });

  it("주소가 없으면 null", () => {
    expect(pickSharedUrl({ title: "그냥 글", text: "주소 없음" })).toBeNull();
  });

  it("url·text가 비면 title에서 찾는다", () => {
    expect(pickSharedUrl({ url: null, text: null, title: "https://t.co/x" })).toBe("https://t.co/x");
  });
});
