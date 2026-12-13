import { describe, expect, it, vi } from "vitest";
import { AddLinkResultSchema, NATIVE_UNSUPPORTED } from "@/domain/native";
import type { AddProductResponse } from "@/domain/product";
import { addLinkWithDevice } from "@/lib/addLinkFlow";
import { ApiError } from "@/lib/clientApi";
import type { NativeClient } from "@/lib/nativeBridge";
import { buildFixtures } from "../helpers/fixtures";

const URL_ = "https://link.coupang.com/a/x";
const NEEDS = "쿠팡은 링크로 불러올 수 없어요. 상품 화면을 스크린샷으로 추가해 주세요.";
const response: AddProductResponse = { product: buildFixtures(new Date("2026-12-01T00:00:00Z"))[0]! };

function nativeReturning(result: unknown): NativeClient & { calls: unknown[][] } {
  const calls: unknown[][] = [];
  return {
    calls,
    call: (async (...args: unknown[]) => {
      calls.push(args);
      if (result instanceof Error) throw result;
      return AddLinkResultSchema.parse(result);
    }) as NativeClient["call"],
  };
}

const needsPage = async () => {
  throw new ApiError(NEEDS, "needs_page");
};

describe("NAT-3 addLink 규약", () => {
  it("NAT-3 addLink 결과는 {status: added, response} | {status: failed, message}", () => {
    expect(AddLinkResultSchema.parse({ status: "added", response }).status).toBe("added");
    expect(AddLinkResultSchema.parse({ status: "failed", message: "x", response: null }).status).toBe("failed");
    expect(AddLinkResultSchema.safeParse({ status: "added" }).success).toBe(false);
  });
});

describe("PAGE-6 앱 입력창 링크도 기기에서 읽는다", () => {
  it("PAGE-6 앱 안에서 서버가 needs_page로 답하면 브리지 addLink로 넘기고 그 결과를 쓴다", async () => {
    const native = nativeReturning({ status: "added", response });
    const onReadingPage = vi.fn();
    const r = await addLinkWithDevice(URL_, { addLink: needsPage, native, onReadingPage });
    expect(r.product.id).toBe(response.product.id);
    expect(native.calls[0]![0]).toBe("addLink");
    expect(native.calls[0]![1]).toEqual({ url: URL_ });
    expect(onReadingPage).toHaveBeenCalledOnce();
  });

  it("PAGE-6 앱 밖(브라우저)에서는 서버 문장 그대로 실패한다", async () => {
    await expect(addLinkWithDevice(URL_, { addLink: needsPage, native: null })).rejects.toThrow(NEEDS);
  });

  it("PAGE-6 addLink를 모르는 옛 앱이면 서버 문장 그대로 실패한다", async () => {
    const native = nativeReturning(new Error(NATIVE_UNSUPPORTED));
    await expect(addLinkWithDevice(URL_, { addLink: needsPage, native })).rejects.toThrow(NEEDS);
  });

  it("PAGE-6 앱이 읽지 못하면 앱의 문장으로 실패한다", async () => {
    const native = nativeReturning({ status: "failed", message: "상품 페이지를 읽지 못했어요." });
    await expect(addLinkWithDevice(URL_, { addLink: needsPage, native })).rejects.toThrow("상품 페이지를 읽지 못했어요.");
  });

  it("PAGE-6 needs_page가 아닌 오류와 성공은 앱으로 넘기지 않는다", async () => {
    const native = nativeReturning({ status: "added", response });
    await expect(
      addLinkWithDevice(URL_, {
        addLink: async () => {
          throw new ApiError("오늘 분석 횟수를 다 썼어요.");
        },
        native,
      }),
    ).rejects.toThrow("오늘 분석 횟수");
    await addLinkWithDevice(URL_, { addLink: async () => response, native });
    expect(native.calls).toHaveLength(0);
  });
});
