import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import manifest from "@/app/manifest";
import { Wordmark } from "@/components/Wordmark";
import { APP_NAME, APP_NAME_EN } from "@/lib/brand";
import { MARK_PATH } from "@/lib/brandMark";
import { ADAPTIVE_FOREGROUND_PATH, launcherForegroundXml, NOTIFICATION_ICON_PATH, notificationXml, readPrimary } from "../scripts/gen-icons";

const root = path.resolve(import.meta.dirname, "..");
const read = (p: string) => readFileSync(path.join(root, p), "utf8").replace(/\r\n/g, "\n");
const css = read("src/styles/tokens.css");

function textFiles(dir: string): string[] {
  return readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap((e) => {
    const p = `${dir}/${e.name}`;
    if (e.isDirectory()) return textFiles(p);
    return /\.(tsx?|css|kt|xml|html|js)$/.test(e.name) ? [p] : [];
  });
}

describe("BRAND-1 서비스 이름은 위시핀(Wishpin)", () => {
  it("BRAND-1 이름 상수와 안드로이드 앱 이름이 같다", () => {
    expect(APP_NAME).toBe("위시핀");
    expect(APP_NAME_EN).toBe("Wishpin");
    expect(read("android/app/src/main/res/values/strings.xml")).toContain(`<string name="app_name">${APP_NAME}</string>`);
  });

  it("BRAND-1 웹·안드로이드 코드에 옛 이름이 남아 있지 않다", () => {
    const old = ["src", "public", "android/app/src"].flatMap(textFiles).filter((p) => /team\s*2/i.test(read(p)));
    expect(old).toEqual([]);
  });

  it("BRAND-1 워드마크 = 심벌(장식) + 위시핀", () => {
    const html = renderToStaticMarkup(createElement(Wordmark));
    expect(html).toContain(MARK_PATH);
    expect(html).toContain('aria-hidden="true"');
    expect(html).toContain("위시핀");
  });
});

describe("BRAND-2 웹 아이콘", () => {
  it("BRAND-2 manifest의 아이콘 파일이 있고 크기가 맞으며, any와 maskable이 다 있다", async () => {
    const icons = manifest().icons ?? [];
    expect(new Set(icons.map((i) => i.purpose))).toEqual(new Set(["any", "maskable"]));
    for (const icon of icons) {
      const meta = await sharp(path.join(root, "public", icon.src)).metadata();
      expect(`${meta.width}x${meta.height}`).toBe(icon.sizes);
    }
  });

  it("BRAND-2 maskable은 모서리까지 꽉 찬 배경이다", async () => {
    const { data } = await sharp(path.join(root, "public/icon-maskable-512.png")).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const hex = [...data.subarray(0, 3)].map((n) => n.toString(16).padStart(2, "0")).join("");
    expect(`#${hex}`).toBe(readPrimary(css));
    expect(data[3]).toBe(255);
  });

  it("BRAND-2 파비콘·애플 아이콘이 있다", () => {
    for (const f of ["favicon.ico", "icon.svg", "apple-icon.png"]) expect(existsSync(path.join(root, "src/app", f))).toBe(true);
    expect(read("src/app/icon.svg")).toContain(MARK_PATH);
  });

  it("BRAND-2 manifest 색은 tokens.css의 --bg·--primary와 같다", () => {
    const m = manifest();
    expect(m.theme_color).toBe(readPrimary(css));
    expect(m.background_color).toBe(/--bg:\s*(#[0-9a-f]{6})/i.exec(css)![1]);
  });
});

describe("BRAND-3 안드로이드 아이콘", () => {
  it("BRAND-3 런처·알림 아이콘이 brandMark.ts와 같다 (다르면 npm run gen:icons)", () => {
    expect(read(ADAPTIVE_FOREGROUND_PATH)).toBe(launcherForegroundXml());
    expect(read(NOTIFICATION_ICON_PATH)).toBe(notificationXml());
  });
});
