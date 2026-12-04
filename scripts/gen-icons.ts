/**
 * 웹앱(홈 화면 추가) 아이콘 생성: public/icon-192.png, public/icon-512.png (하트, SPEC §7.2)
 * 실행: node scripts/gen-icons.ts   (Node 22.18+ / 24는 TypeScript를 바로 실행한다)
 * 색은 src/styles/tokens.css의 --primary와 같다.
 */
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

const PRIMARY = "#6C5CE7";

const svg = (size: number) => `
<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 100 100">
  <rect width="100" height="100" rx="22" ry="22" fill="${PRIMARY}"/>
  <path d="M50 78 C20 58 18 40 26 31 C34 22 46 25 50 34 C54 25 66 22 74 31 C82 40 80 58 50 78 Z" fill="#ffffff"/>
</svg>`;

const out = path.join(process.cwd(), "public");
fs.mkdirSync(out, { recursive: true });
for (const size of [192, 512]) {
  await sharp(Buffer.from(svg(size))).png().toFile(path.join(out, `icon-${size}.png`));
  console.log(`public/icon-${size}.png`);
}
