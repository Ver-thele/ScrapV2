/**
 * SPEC §7.1: 이미지는 올리기 전에 브라우저에서 줄인다 — 긴 변 2000px, JPEG 품질 0.85, 3.5MB 이하.
 * (Vercel 함수의 요청 본문 한도가 4.5MB) 크기가 넘으면 품질을 낮추고, 그래도 넘으면 변을 줄인다.
 */
export const MAX_SIDE = 2000;
export const JPEG_QUALITY = 0.85;
export const MAX_UPLOAD_BYTES = 3.5 * 1024 * 1024;
const QUALITY_STEPS = [JPEG_QUALITY, 0.75, 0.65];
const SHRINK = 0.8;
const MIN_SIDE = 480;

/** 긴 변이 maxSide를 넘지 않게 비율을 유지한 크기. 작으면 그대로. */
export function fitWithin(width: number, height: number, maxSide = MAX_SIDE): { width: number; height: number } {
  const long = Math.max(width, height);
  if (long <= maxSide) return { width, height };
  const r = maxSide / long;
  return { width: Math.max(1, Math.round(width * r)), height: Math.max(1, Math.round(height * r)) };
}

/** 시도할 (긴 변, 품질) 순서. 품질을 먼저 낮추고, 그다음 변을 줄인다. */
export function compressionPlan(width: number, height: number): { width: number; height: number; quality: number }[] {
  const plan: { width: number; height: number; quality: number }[] = [];
  let side = Math.min(MAX_SIDE, Math.max(width, height));
  for (;;) {
    const size = fitWithin(width, height, side);
    const qualities = plan.length === 0 ? QUALITY_STEPS : [QUALITY_STEPS[QUALITY_STEPS.length - 1]!];
    for (const quality of qualities) plan.push({ ...size, quality });
    if (side <= MIN_SIDE) return plan;
    side = Math.max(MIN_SIDE, Math.round(side * SHRINK));
  }
}

export class CompressError extends Error {
  constructor() {
    super("이미지를 줄이지 못했어요. 다른 이미지로 시도하거나 스크린샷을 다시 찍어 주세요.");
    this.name = "CompressError";
  }
}

function toBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
}

/** 브라우저 전용. 줄인 JPEG 파일을 돌려준다. 읽지 못하는 형식이면 작은 원본은 그대로 보낸다. */
export async function compressImage(file: File): Promise<File> {
  let bitmap: ImageBitmap;
  try {
    // EXIF 회전을 반영해서 읽는다
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    if (file.size <= MAX_UPLOAD_BYTES) return file;
    throw new CompressError();
  }
  try {
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new CompressError();
    for (const step of compressionPlan(bitmap.width, bitmap.height)) {
      canvas.width = step.width;
      canvas.height = step.height;
      ctx.drawImage(bitmap, 0, 0, step.width, step.height);
      const blob = await toBlob(canvas, step.quality);
      if (blob && blob.size <= MAX_UPLOAD_BYTES) {
        const name = file.name.replace(/\.[^.]+$/, "") + ".jpg";
        return new File([blob], name, { type: "image/jpeg" });
      }
    }
    throw new CompressError();
  } finally {
    bitmap.close();
  }
}
