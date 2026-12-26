/**
 * 위시핀 아이콘 생성(BRAND-2·BRAND-3). 모양은 src/lib/brandMark.ts, 색은 src/styles/tokens.css의 --primary·--on-primary.
 * 웹: public/icon-*.png, src/app/{favicon.ico,icon.svg,apple-icon.png} / 안드로이드: 런처·알림 벡터
 * 실행: npm run gen:icons   (Node 22.18+ / 24는 TypeScript를 바로 실행한다)
 */
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { MARK_BOX, MARK_PATH, MARK_VIEWBOX } from "../src/lib/brandMark.ts";

export const ADAPTIVE_FOREGROUND_PATH = "android/app/src/main/res/drawable/ic_launcher_foreground.xml";
export const NOTIFICATION_ICON_PATH = "android/app/src/main/res/drawable/ic_notification.xml";

/** 앱 아이콘 한 변에서 심벌이 차지하는 비율. maskable 안전 영역(지름 80% 원) 안에 든다. */
const MARK_RATIO = 0.56;

/** 라이트 값(파일에서 처음 나오는 선언)을 읽는다. */
function readToken(css: string, name: string): string {
  const m = new RegExp(`${name}:\\s*(#[0-9a-f]{6})\\s*;`, "i").exec(css);
  if (!m) throw new Error(`tokens.css에 ${name}이 없어요`);
  return m[1]!.toLowerCase();
}
export const readPrimary = (css: string) => readToken(css, "--primary");

/** 심벌을 한 변 canvas인 판 가운데에 size 크기로 놓는 배율과 이동 */
function place(canvas: number, size: number) {
  const round = (n: number) => Number(n.toFixed(4));
  const scale = size / MARK_BOX.size;
  const start = (canvas - size) / 2;
  return { scale: round(scale), x: round(start - MARK_BOX.x * scale), y: round(start - MARK_BOX.y * scale) };
}

function appIconSvg(size: number, radius: number, bg: string, fg: string): string {
  const p = place(100, 100 * MARK_RATIO);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 100 100"><rect width="100" height="100" rx="${radius}" fill="${bg}"/><path transform="translate(${p.x} ${p.y}) scale(${p.scale})" d="${MARK_PATH}" fill="${fg}"/></svg>`;
}

/** 파비콘: 배경 없이 심벌만(작을 때 더 크게 보인다) */
const faviconSvg = (color: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${MARK_VIEWBOX}"><path d="${MARK_PATH}" fill="${color}"/></svg>\n`;

/** PNG를 담은 .ico */
function ico(images: Array<{ size: number; png: Buffer }>): Buffer {
  const head = Buffer.alloc(6 + 16 * images.length);
  head.writeUInt16LE(1, 2);
  head.writeUInt16LE(images.length, 4);
  let offset = head.length;
  images.forEach(({ size, png }, i) => {
    const at = 6 + 16 * i;
    head.writeUInt8(size, at);
    head.writeUInt8(size, at + 1);
    head.writeUInt16LE(1, at + 4);
    head.writeUInt16LE(32, at + 6);
    head.writeUInt32LE(png.length, at + 8);
    head.writeUInt32LE(offset, at + 12);
    offset += png.length;
  });
  return Buffer.concat([head, ...images.map((i) => i.png)]);
}

function vectorXml(dp: number, viewport: number, markSize: number, note: string): string {
  const p = place(viewport, markSize);
  return `<?xml version="1.0" encoding="utf-8"?>
<!-- 자동 생성 파일이에요. src/lib/brandMark.ts를 고친 뒤 npm run gen:icons를 돌리세요. ${note} -->
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="${dp}dp"
    android:height="${dp}dp"
    android:viewportWidth="${viewport}"
    android:viewportHeight="${viewport}">
    <group
        android:scaleX="${p.scale}"
        android:scaleY="${p.scale}"
        android:translateX="${p.x}"
        android:translateY="${p.y}">
        <path
            android:fillColor="@color/scrap_on_primary"
            android:pathData="${MARK_PATH}" />
    </group>
</vector>
`;
}

/** 적응형 아이콘은 108dp 중 가운데 72dp만 보인다. 보이는 부분을 웹 아이콘과 같은 비율로 맞춘다. */
export const launcherForegroundXml = () => vectorXml(108, 108, 72 * MARK_RATIO, "108dp 캔버스의 가운데 안전 영역에 둔다.");
export const notificationXml = () => vectorXml(24, 24, 21, "알림·진행 시트용 단색 아이콘.");

async function main() {
  const root = path.resolve(import.meta.dirname, "..");
  const css = fs.readFileSync(path.join(root, "src/styles/tokens.css"), "utf8");
  const bg = readPrimary(css);
  const fg = readToken(css, "--on-primary");
  const write = (file: string, data: string | Buffer) => {
    fs.writeFileSync(path.join(root, file), data);
    console.log(file);
  };
  const png = (svg: string, size: number) => sharp(Buffer.from(svg), { density: 300 }).resize(size, size).png().toBuffer();

  for (const size of [192, 512]) write(`public/icon-${size}.png`, await png(appIconSvg(size, 22, bg, fg), size));
  write("public/icon-maskable-512.png", await png(appIconSvg(512, 0, bg, fg), 512));
  write("src/app/apple-icon.png", await png(appIconSvg(180, 0, bg, fg), 180));
  write("src/app/icon.svg", faviconSvg(bg));
  write("src/app/favicon.ico", ico(await Promise.all([16, 32, 48].map(async (size) => ({ size, png: await png(faviconSvg(bg), size) })))));
  write(ADAPTIVE_FOREGROUND_PATH, launcherForegroundXml());
  write(NOTIFICATION_ICON_PATH, notificationXml());
}

// 직접 실행했을 때만 파일을 쓴다(테스트에서 import할 때는 쓰지 않는다)
if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename ?? "")) await main();
