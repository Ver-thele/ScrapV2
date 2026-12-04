/** 스크린샷에서 상품 사진 영역을 잘라 작은 WEBP 썸네일로 만든다. 좌표는 이미지 너비/높이에 대한 0~1 비율. */
export interface ImageBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

const MAX_SIDE = 600;
const MIN_FRACTION = 0.05; // 너무 작은 영역은 잘못 읽은 것으로 본다

/** 모델이 준 좌표를 이미지 안으로 맞춘다. 쓸 수 없으면 null */
export function normalizeBox(box: ImageBox | null | undefined): ImageBox | null {
  if (!box) return null;
  const v = [box.x, box.y, box.width, box.height];
  if (!v.every((n) => typeof n === "number" && Number.isFinite(n))) return null;
  const x = Math.min(Math.max(box.x, 0), 1);
  const y = Math.min(Math.max(box.y, 0), 1);
  const width = Math.min(box.width, 1 - x);
  const height = Math.min(box.height, 1 - y);
  if (width < MIN_FRACTION || height < MIN_FRACTION) return null;
  return { x, y, width, height };
}

/** box가 null이면 이미지 전체. 이미지를 읽지 못하면 null(썸네일 없이 진행) */
export async function makeThumbnail(data: Uint8Array, box: ImageBox | null): Promise<Uint8Array | null> {
  try {
    const sharp = (await import("sharp")).default;
    // EXIF 회전을 먼저 반영해야 좌표(보이는 화면 기준)가 맞는다
    const upright = await sharp(data, { failOn: "none" }).rotate().toBuffer();
    let img = sharp(upright);
    if (box) {
      const { width = 0, height = 0 } = await img.metadata();
      if (!width || !height) return null;
      const left = Math.min(Math.floor(box.x * width), width - 1);
      const top = Math.min(Math.floor(box.y * height), height - 1);
      const w = Math.max(1, Math.min(Math.round(box.width * width), width - left));
      const h = Math.max(1, Math.min(Math.round(box.height * height), height - top));
      img = img.extract({ left, top, width: w, height: h });
    }
    return await img.resize({ width: MAX_SIDE, height: MAX_SIDE, fit: "inside", withoutEnlargement: true }).webp({ quality: 82 }).toBuffer();
  } catch {
    return null;
  }
}
