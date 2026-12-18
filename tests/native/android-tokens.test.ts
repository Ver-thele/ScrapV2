import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  ANDROID_COLORS_PATH,
  ANDROID_NIGHT_COLORS_PATH,
  ANDROID_TOKENS_PATH,
  generateAndroidColors,
  generateAndroidTokens,
  parseTokens,
  splitThemes,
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
    const night = readFileSync(path.join(root, ANDROID_NIGHT_COLORS_PATH), "utf8");
    expect(night.replace(/\r\n/g, "\n")).toBe(generateAndroidColors(css, "dark"));
  });

  it("NAT-T1 다크 블록(@media prefers-color-scheme: dark)은 DarkColors·values-night로, 없는 이름은 라이트 값", () => {
    const css = `:root { --bg: #ffffff; --text: #111111; --radius-card: 4px; }
      @media (prefers-color-scheme: dark) { :root { --bg: #141413; } }`;
    expect(splitThemes(css).light).not.toContain("#141413");
    const kt = generateAndroidTokens(css);
    expect(kt).toContain("object DarkColors {\n        val Bg = Color(0xFF141413)\n        val Text = Color(0xFF111111)\n    }");
    expect(kt).toContain("val Bg = Color(0xFFFFFFFF)");
    expect(generateAndroidColors(css, "dark")).toContain('<color name="scrap_bg">#FF141413</color>');
  });

  it("NAT-T1 리소스 색 이름은 scrap_ + 스네이크", () => {
    expect(generateAndroidColors(":root { --primary-weak: #EFEDFD; }")).toContain('<color name="scrap_primary_weak">#FFEFEDFD</color>');
  });
});
