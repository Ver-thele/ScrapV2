/**
 * SPEC §14: 앱의 네이티브 화면도 웹과 같은 Pretendard를 쓴다. 안드로이드 res/font는 woff를 못 읽어서
 * 웹용 서브셋 woff(KS X 1001 한글 + 라틴, 약 350KB)를 TTF로 풀어 넣는다(전체 TTF는 2.7MB씩이라 앱이 커진다).
 * 서브셋에 없는 글자는 안드로이드가 시스템 폰트로 대신 그린다.
 * 실행: node scripts/androidFonts.ts   (Pretendard는 OFL-1.1)
 */
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

const WEIGHTS = [
  ["Regular", "pretendard_regular"],
  ["Medium", "pretendard_medium"],
  ["SemiBold", "pretendard_semibold"],
  ["Bold", "pretendard_bold"],
] as const;

/** WOFF 1.0 → sfnt(TTF/OTF). 표마다 zlib으로 눌려 있으면 풀고, 4바이트 경계로 다시 붙인다. */
export function woffToSfnt(woff: Buffer): Buffer {
  if (woff.readUInt32BE(0) !== 0x774f4646) throw new Error("WOFF가 아니에요");
  const flavor = woff.readUInt32BE(4);
  const numTables = woff.readUInt16BE(12);
  const tables: Array<{ tag: number; checksum: number; data: Buffer }> = [];
  for (let i = 0; i < numTables; i++) {
    const e = 44 + i * 20;
    const tag = woff.readUInt32BE(e);
    const offset = woff.readUInt32BE(e + 4);
    const compLength = woff.readUInt32BE(e + 8);
    const origLength = woff.readUInt32BE(e + 12);
    const checksum = woff.readUInt32BE(e + 16);
    const raw = woff.subarray(offset, offset + compLength);
    const data = compLength < origLength ? zlib.inflateSync(raw) : Buffer.from(raw);
    if (data.length !== origLength) throw new Error("표 길이가 맞지 않아요");
    tables.push({ tag, checksum, data });
  }
  let pow = 1;
  let log = 0;
  while (pow * 2 <= numTables) {
    pow *= 2;
    log++;
  }
  const header = Buffer.alloc(12 + numTables * 16);
  header.writeUInt32BE(flavor, 0);
  header.writeUInt16BE(numTables, 4);
  header.writeUInt16BE(pow * 16, 6);
  header.writeUInt16BE(log, 8);
  header.writeUInt16BE(numTables * 16 - pow * 16, 10);
  const parts: Buffer[] = [header];
  let offset = header.length;
  tables.forEach((t, i) => {
    const r = 12 + i * 16;
    header.writeUInt32BE(t.tag, r);
    header.writeUInt32BE(t.checksum, r + 4);
    header.writeUInt32BE(offset, r + 8);
    header.writeUInt32BE(t.data.length, r + 12);
    const padded = Buffer.alloc((t.data.length + 3) & ~3);
    t.data.copy(padded);
    parts.push(padded);
    offset += padded.length;
  });
  return Buffer.concat(parts);
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename ?? "")) {
  const root = path.resolve(import.meta.dirname, "..");
  const src = path.join(root, "node_modules/pretendard/dist/web/static/woff-subset");
  const dst = path.join(root, "android/app/src/main/res/font");
  fs.mkdirSync(dst, { recursive: true });
  for (const [weight, name] of WEIGHTS) {
    const out = woffToSfnt(fs.readFileSync(path.join(src, `Pretendard-${weight}.subset.woff`)));
    fs.writeFileSync(path.join(dst, `${name}.ttf`), out);
    console.log(`썼어요: ${name}.ttf (${Math.round(out.length / 1024)}KB)`);
  }
}
