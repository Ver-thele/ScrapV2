import sharp from "sharp";
import { beforeAll, describe, expect, it } from "vitest";
import { makeThumbnail, normalizeBox } from "@/server/extractor/thumbnail";
import type { LlmProduct, ProductLlm } from "@/server/extractor/llm";
import { createRealExtractor } from "@/server/extractor/realExtractor";
import { createMockExtractor } from "@/server/extractor/mockExtractor";

// 왼쪽 위 절반은 빨강, 나머지는 파랑인 200x100 이미지
let png: Uint8Array;
beforeAll(async () => {
  const red = await sharp({ create: { width: 100, height: 100, channels: 3, background: "#ff0000" } }).png().toBuffer();
  png = await sharp({ create: { width: 200, height: 100, channels: 3, background: "#0000ff" } })
    .composite([{ input: red, left: 0, top: 0 }])
    .png()
    .toBuffer();
});

const llmResult = (over: Partial<LlmProduct> = {}): LlmProduct => ({
  isProductPage: true, name: "니트", brand: null, price: 10000, originalPrice: null, discountEndsOn: null,
  imageUrl: "https://hallucinated.example/x.jpg", mainCategory: "상의", subCategory: "니트",
  seasons: [], color: null, formality: null, styleTags: [], ...over,
});
const llmOf = (r: LlmProduct): ProductLlm => ({ extract: async () => r });

async function centerColor(webp: Uint8Array) {
  const { data, info } = await sharp(webp).raw().toBuffer({ resolveWithObject: true });
  const i = (Math.floor(info.height / 2) * info.width + Math.floor(info.width / 2)) * info.channels;
  return [data[i], data[i + 1], data[i + 2]];
}

describe("normalizeBox", () => {
  it("범위를 이미지 안으로 맞추고, 너무 작거나 이상한 값은 버린다", () => {
    expect(normalizeBox({ x: -0.1, y: 0, width: 0.5, height: 2 })).toEqual({ x: 0, y: 0, width: 0.5, height: 1 });
    expect(normalizeBox({ x: 0.5, y: 0.5, width: 0.01, height: 0.5 })).toBeNull();
    expect(normalizeBox({ x: NaN, y: 0, width: 1, height: 1 })).toBeNull();
    expect(normalizeBox(null)).toBeNull();
  });
});

describe("makeThumbnail", () => {
  it("지정한 영역만 잘라낸다", async () => {
    const thumb = (await makeThumbnail(png, { x: 0, y: 0, width: 0.5, height: 1 }))!;
    const meta = await sharp(thumb).metadata();
    expect(meta.format).toBe("webp");
    expect(meta.width).toBe(100);
    expect(meta.height).toBe(100);
    const [r, , b] = await centerColor(thumb);
    expect(r).toBeGreaterThan(200);
    expect(b).toBeLessThan(60);
  });
  it("이미지가 아니면 null", async () => {
    expect(await makeThumbnail(new Uint8Array([1, 2, 3]), null)).toBeNull();
  });
});

describe("스크린샷 썸네일 (실제 추출기)", () => {
  const shot = () => ({ filename: "a.png", mimeType: "image/png", data: png });
  it("§6 사진 영역을 잘라 Storage에 저장하고 그 경로를 imagePath로 쓴다 (모델이 준 이미지 주소는 무시)", async () => {
    const saved: Uint8Array[] = [];
    const ex = createRealExtractor({
      llm: llmOf(llmResult({ imageBox: { x: 0, y: 0, width: 0.5, height: 1 } })),
      saveImage: async (b) => (saved.push(b), "dev/test.webp"),
    });
    const r = await ex.extractFromScreenshot(shot());
    expect(r.imagePath).toBe("dev/test.webp");
    expect(r.imageUrl).toBeNull();
    expect((await centerColor(saved[0]!))[0]).toBeGreaterThan(200);
  });
  it("영역을 못 찾으면 imageUrl·imagePath 모두 null", async () => {
    const ex = createRealExtractor({ llm: llmOf(llmResult({ imageBox: null })), saveImage: async () => "/x" });
    const r = await ex.extractFromScreenshot(shot());
    expect(r.imageUrl).toBeNull();
    expect(r.imagePath).toBeNull();
  });
  it("§6 mock은 스크린샷 전체를 썸네일로 저장한다(imagePath)", async () => {
    const ex = createMockExtractor(undefined, async () => "dev/m.webp");
    const r = await ex.extractFromScreenshot(shot());
    expect(r.imagePath).toBe("dev/m.webp");
    expect(r.imageUrl).toBeNull();
  });
});
