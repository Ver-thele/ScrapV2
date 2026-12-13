import { describe, expect, it } from "vitest";
import { UnsupportedSiteError, unsupportedSiteMessage } from "@/server/extractor/pageFetch";
import { SiteBlockedError } from "@/server/extractor/realExtractor";
import { describeError } from "@/server/http";
import { NeedsPageError } from "@/server/products/service";

describe("PAGE-1 앱에 '기기에서 읽기' 신호(code needs_page)를 주는 오류", () => {
  it("PAGE-1 EXT-1 링크(NeedsPageError)는 400 + needs_page", () => {
    expect(describeError(new NeedsPageError("x"), "t")).toEqual({ status: 400, message: "x", code: "needs_page" });
  });

  it("PAGE-1 짧은 주소(naver.me)가 리다이렉트 끝에서 EXT-1 쇼핑몰로 판정되면(UnsupportedSiteError) 422 + needs_page", () => {
    const msg = unsupportedSiteMessage("https://brand.naver.com/a/products/1")!;
    expect(describeError(new UnsupportedSiteError(msg), "t")).toEqual({ status: 422, message: msg, code: "needs_page" });
  });

  it("PAGE-1 서버가 막히고 웹 페치도 실패(SiteBlockedError)하면 422 + needs_page", () => {
    expect(describeError(new SiteBlockedError("막힘"), "t").code).toBe("needs_page");
  });
});
