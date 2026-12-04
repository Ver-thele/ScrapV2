import { describe, expect, it } from "vitest";
import { compressionPlan, fitWithin, JPEG_QUALITY, MAX_SIDE, MAX_UPLOAD_BYTES } from "@/lib/compressImage";

describe("§7.1 브라우저 이미지 압축 계획", () => {
  it("§7.1 기준값: 긴 변 2000px, JPEG 0.85, 3.5MB (Vercel 본문 4.5MB 아래)", () => {
    expect(MAX_SIDE).toBe(2000);
    expect(JPEG_QUALITY).toBe(0.85);
    expect(MAX_UPLOAD_BYTES).toBe(3.5 * 1024 * 1024);
    expect(MAX_UPLOAD_BYTES).toBeLessThan(4.5 * 1024 * 1024);
  });

  it("§7.1 긴 변을 2000px로 맞추고 비율은 유지, 작은 사진은 키우지 않는다", () => {
    expect(fitWithin(4032, 3024)).toEqual({ width: 2000, height: 1500 });
    expect(fitWithin(1170, 2532)).toEqual({ width: 924, height: 2000 });
    expect(fitWithin(800, 600)).toEqual({ width: 800, height: 600 });
  });

  it("§7.1 첫 시도는 2000px · 0.85, 그다음 품질을 낮추고, 그래도 크면 변을 줄인다", () => {
    const plan = compressionPlan(4032, 3024);
    expect(plan[0]).toEqual({ width: 2000, height: 1500, quality: 0.85 });
    expect(plan[1]?.width).toBe(2000);
    expect(plan[1]!.quality).toBeLessThan(0.85);
    const sides = plan.map((s) => Math.max(s.width, s.height));
    expect(sides).toEqual([...sides].sort((a, b) => b - a)); // 변은 줄어들기만
    expect(Math.min(...sides)).toBeGreaterThanOrEqual(480);
  });
});
