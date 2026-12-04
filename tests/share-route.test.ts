import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";

const DEVICE = randomUUID();
let cookieValue: string | undefined;

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (name === "sid" && cookieValue !== undefined ? { name, value: cookieValue } : undefined),
  }),
}));

const service = vi.hoisted(() => ({
  addFromLink: vi.fn(),
  addFromScreenshot: vi.fn(),
}));
vi.mock("@/server/products", () => ({ getProductService: () => service }));

import { resolveShare } from "../src/app/share/resolveShare";
import { POST } from "../src/app/share/route";
import * as shareRoute from "../src/app/share/route";
import { LimitExceededError } from "../src/server/products/service";

const added = (main: string) => ({ product: { category: { main, sub: "x" } } });

function form(fields: Record<string, string | File>) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.append(k, v);
  return fd;
}

beforeEach(() => {
  cookieValue = DEVICE;
  vi.stubEnv("STORE", "memory");
  service.addFromLink.mockReset();
  service.addFromScreenshot.mockReset();
});

describe("§7.2 resolveShare", () => {
  it("글 속 링크로 상품을 담고 /saved?shared=<대분류>를 돌려준다", async () => {
    service.addFromLink.mockResolvedValue(added("상의"));
    expect(await resolveShare(DEVICE, form({ text: "니트 https://a.com/p/1 확인" }))).toBe("/saved?shared=" + encodeURIComponent("상의"));
    expect(service.addFromLink).toHaveBeenCalledWith(DEVICE, "https://a.com/p/1");
  });

  it("링크도 파일도 없으면 shareError", async () => {
    const target = await resolveShare(DEVICE, form({ text: "주소 없음" }));
    expect(target.startsWith("/saved?shareError=")).toBe(true);
    expect(decodeURIComponent(target.slice("/saved?shareError=".length))).toContain("상품 링크를 찾지 못했어요");
    expect(service.addFromLink).not.toHaveBeenCalled();
  });

  it("빈 파일(크기 0)은 무시하고 링크로 처리한다", async () => {
    service.addFromLink.mockResolvedValue(added("아우터"));
    const empty = new File([], "a.png", { type: "image/png" });
    expect(await resolveShare(DEVICE, form({ file: empty, url: "https://a.com/p/2" }))).toBe("/saved?shared=" + encodeURIComponent("아우터"));
    expect(service.addFromScreenshot).not.toHaveBeenCalled();
  });

  it("파일이 있으면 스크린샷으로 담는다", async () => {
    service.addFromScreenshot.mockResolvedValue(added("신발"));
    const img = new File([new Uint8Array([1, 2, 3])], "s.png", { type: "image/png" });
    expect(await resolveShare(DEVICE, form({ file: img }))).toBe("/saved?shared=" + encodeURIComponent("신발"));
    expect(service.addFromScreenshot.mock.calls[0]![0]).toBe(DEVICE);
    expect(service.addFromScreenshot.mock.calls[0]![1]).toMatchObject({ filename: "s.png", mimeType: "image/png" });
  });

  it("우리가 쓴 오류 문장은 shareError로 그대로 전달한다", async () => {
    service.addFromLink.mockRejectedValue(new LimitExceededError());
    const target = await resolveShare(DEVICE, form({ url: "https://a.com/p" }));
    expect(decodeURIComponent(target.slice("/saved?shareError=".length))).toBe("오늘 분석 횟수를 다 썼어요. 내일 다시 시도해 주세요.");
  });

  it("알 수 없는 오류는 내부 메시지를 숨기고 일반 문장으로 바꾼다", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    service.addFromLink.mockRejectedValue(new Error("sk-secret-key leaked"));
    const target = await resolveShare(DEVICE, form({ url: "https://a.com/p" }));
    expect(target).not.toContain("secret");
    expect(decodeURIComponent(target.slice("/saved?shareError=".length))).toContain("분석하지 못했어요");
  });
});

describe("§7.2 POST /share", () => {
  it("§6 maxDuration = 300", () => {
    expect(shareRoute.maxDuration).toBe(300);
  });

  async function readAll(res: Response) {
    const reader = res.body!.getReader();
    const dec = new TextDecoder();
    let all = "";
    for (let r = await reader.read(); !r.done; r = await reader.read()) all += dec.decode(r.value);
    return all;
  }

  it("분석이 끝나기 전에 '업로드 중' 화면을 먼저 보내고, 끝나면 저장함으로 이동시킨다", async () => {
    let finish!: (v: unknown) => void;
    service.addFromLink.mockReturnValue(new Promise((r) => (finish = r)));

    const res = await POST(new Request("http://localhost/share", { method: "POST", body: form({ url: "https://a.com/p/1" }) }));
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/html");

    const reader = res.body!.getReader();
    const dec = new TextDecoder();
    const first = dec.decode((await reader.read()).value);
    expect(first).toContain("업로드 중");
    expect(first).not.toContain("location.replace");

    finish(added("상의"));
    let rest = "";
    for (let r = await reader.read(); !r.done; r = await reader.read()) rest += dec.decode(r.value);
    expect(rest).toContain(`location.replace("/saved?shared=${encodeURIComponent("상의")}")`);
  });

  it("§4 쿠키(sid)의 기기로 담는다", async () => {
    service.addFromLink.mockResolvedValue(added("상의"));
    await readAll(await POST(new Request("http://localhost/share", { method: "POST", body: form({ url: "https://a.com/p/1" }) })));
    expect(service.addFromLink.mock.calls[0]![0]).toBe(DEVICE);
  });

  it("§7.2 sid 쿠키가 없으면 담지 않고 shareError로 안내한다", async () => {
    cookieValue = undefined;
    const html = await readAll(await POST(new Request("http://localhost/share", { method: "POST", body: form({ url: "https://a.com/p/1" }) })));
    expect(service.addFromLink).not.toHaveBeenCalled();
    expect(html).toContain("location.replace(\"/saved?shareError=");
  });
});
