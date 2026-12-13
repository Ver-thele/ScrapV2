import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  ANDROID_COLORS_PATH,
  ANDROID_TOKENS_PATH,
  generateAndroidColors,
  generateAndroidTokens,
  parseTokens,
} from "../../scripts/androidTokens";

const root = path.resolve(import.meta.dirname, "../..");

describe("NAT-T1 안드로이드 디자인 토큰은 tokens.css에서 만든다", () => {
  it("NAT-T1 hex·rgba 색, px 치수, 그림자를 읽는다", () => {
    const t = parseTokens(`:root {
      --bg: #f5f6f8;
      --primary-weak: #EFEDFD;
      --radius-card: 20px;
      --shadow: 0 2px 12px rgba(25, 31, 40, 0.06);
      --font-mono: ui-monospace, monospace;
      --focus-ring: 0 0 0 3px var(--primary-weak);
    }`);
    expect(t.colors).toEqual([
      { name: "Bg", argb: "0xFFF5F6F8" },
      { name: "PrimaryWeak", argb: "0xFFEFEDFD" },
    ]);
    expect(t.dimens).toEqual([{ name: "RadiusCard", dp: 20 }]);
    expect(t.shadows).toEqual([{ name: "Shadow", x: 0, y: 2, blur: 12, argb: "0x0F191F28" }]);
  });

  it("NAT-T1 android의 Tokens.kt가 지금 tokens.css와 같다 (다르면 npm run gen:android-tokens)", () => {
    const css = readFileSync(path.join(root, "src/styles/tokens.css"), "utf8");
    const kt = readFileSync(path.join(root, ANDROID_TOKENS_PATH), "utf8");
    expect(kt.replace(/\r\n/g, "\n")).toBe(generateAndroidTokens(css));
    const xml = readFileSync(path.join(root, ANDROID_COLORS_PATH), "utf8");
    expect(xml.replace(/\r\n/g, "\n")).toBe(generateAndroidColors(css));
  });

  it("NAT-T1 리소스 색 이름은 scrap_ + 스네이크", () => {
    expect(generateAndroidColors(":root { --primary-weak: #EFEDFD; }")).toContain('<color name="scrap_primary_weak">#FFEFEDFD</color>');
  });
});
