/**
 * SPEC §14 NAT-T1: 안드로이드 앱의 네이티브 화면이 웹과 같은 디자인 언어를 쓰도록
 * src/styles/tokens.css에서 Compose용 Tokens.kt를 만든다. 정본은 tokens.css 하나다.
 * 실행: npm run gen:android-tokens   (테스트가 어긋남을 잡는다)
 */
import fs from "node:fs";
import path from "node:path";

export const ANDROID_TOKENS_PATH = "android/app/src/main/java/app/pulsescrap/android/ui/theme/Tokens.kt";
/** 매니페스트·아이콘·알림처럼 XML 리소스에서 쓰는 색 */
export const ANDROID_COLORS_PATH = "android/app/src/main/res/values/tokens_colors.xml";
/** 다크(시스템 설정)일 때 쓰는 색 리소스 */
export const ANDROID_NIGHT_COLORS_PATH = "android/app/src/main/res/values-night/tokens_colors.xml";

const DARK_RE = /@media\s*\(prefers-color-scheme:\s*dark\)\s*\{/;

/** tokens.css를 라이트(기본)와 다크(@media 블록 안) 두 부분으로 나눈다. */
export function splitThemes(css: string): { light: string; dark: string } {
  const body = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const m = DARK_RE.exec(body);
  if (!m) return { light: body, dark: "" };
  // 여는 괄호부터 짝이 맞는 닫는 괄호까지
  let depth = 1;
  let i = m.index + m[0].length;
  for (; i < body.length && depth > 0; i++) {
    if (body[i] === "{") depth++;
    else if (body[i] === "}") depth--;
  }
  return { light: body.slice(0, m.index) + body.slice(i), dark: body.slice(m.index + m[0].length, i - 1) };
}

export interface ParsedTokens {
  colors: Array<{ name: string; argb: string }>;
  dimens: Array<{ name: string; dp: number }>;
  shadows: Array<{ name: string; x: number; y: number; blur: number; argb: string }>;
}

const hex2 = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, "0").toUpperCase();

/** --primary-weak → PrimaryWeak */
const pascal = (cssName: string) =>
  cssName
    .replace(/^--/, "")
    .split("-")
    .map((s) => s.charAt(0).toUpperCase() + s.slice(1))
    .join("");

function hexToArgb(hex: string): string | null {
  const h = hex.replace("#", "");
  const full = h.length === 3 ? [...h].map((c) => c + c).join("") : h;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return null;
  return `0xFF${full.toUpperCase()}`;
}

function rgbaToArgb(r: string, g: string, b: string, a: string): string {
  return `0x${hex2(Number(a) * 255)}${hex2(Number(r))}${hex2(Number(g))}${hex2(Number(b))}`;
}

export function parseTokens(css: string): ParsedTokens {
  const out: ParsedTokens = { colors: [], dimens: [], shadows: [] };
  const body = css.replace(/\/\*[\s\S]*?\*\//g, "");
  for (const m of body.matchAll(/(--[a-z0-9-]+)\s*:\s*([^;]+);/gi)) {
    const name = pascal(m[1]!);
    const value = m[2]!.trim().replace(/\s+/g, " ");
    if (/^#[0-9a-f]{3,6}$/i.test(value)) {
      const argb = hexToArgb(value);
      if (argb) out.colors.push({ name, argb });
      continue;
    }
    const px = /^(-?\d+(?:\.\d+)?)px$/.exec(value);
    if (px) {
      out.dimens.push({ name, dp: Number(px[1]) });
      continue;
    }
    const shadow = /^(-?\d+)(?:px)? (-?\d+)(?:px)? (\d+)(?:px)? rgba\(\s*(\d+),\s*(\d+),\s*(\d+),\s*([\d.]+)\s*\)$/.exec(value);
    if (shadow) {
      const [, x, y, blur, r, g, b, a] = shadow;
      out.shadows.push({ name, x: Number(x), y: Number(y), blur: Number(blur), argb: rgbaToArgb(r!, g!, b!, a!) });
    }
    // 폰트·var() 조합(포커스 링 등)은 네이티브에서 따로 쓴다
  }
  return out;
}

const num = (n: number) => (Number.isInteger(n) ? `${n}` : `${n}f`);

/** 다크 색: 다크 블록에 없는 이름은 라이트 값을 그대로 쓴다(같은 이름·순서). */
function darkColors(css: string): ParsedTokens["colors"] {
  const { light, dark } = splitThemes(css);
  const over = new Map(parseTokens(dark).colors.map((c) => [c.name, c.argb] as const));
  return parseTokens(light).colors.map((c) => ({ name: c.name, argb: over.get(c.name) ?? c.argb }));
}

export function generateAndroidTokens(css: string): string {
  const t = parseTokens(splitThemes(css).light);
  const dark = darkColors(css);
  const lines = [
    "// 자동 생성 파일이에요. 고치지 말고 src/styles/tokens.css를 고친 뒤 npm run gen:android-tokens를 돌리세요.",
    "package app.pulsescrap.android.ui.theme",
    "",
    "import androidx.compose.ui.graphics.Color",
    "import androidx.compose.ui.unit.Dp",
    "import androidx.compose.ui.unit.dp",
    "",
    "data class TokenShadow(val x: Dp, val y: Dp, val blur: Dp, val color: Color)",
    "",
    "object ScrapTokens {",
    "    object Colors {",
    ...t.colors.map((c) => `        val ${c.name} = Color(${c.argb})`),
    "    }",
    "",
    "    /** 시스템 다크 모드 */",
    "    object DarkColors {",
    ...dark.map((c) => `        val ${c.name} = Color(${c.argb})`),
    "    }",
    "",
    "    object Dimens {",
    ...t.dimens.map((d) => `        val ${d.name} = ${num(d.dp)}.dp`),
    "    }",
    "",
    "    object Shadows {",
    ...t.shadows.map((s) => `        val ${s.name} = TokenShadow(${num(s.x)}.dp, ${num(s.y)}.dp, ${num(s.blur)}.dp, Color(${s.argb}))`),
    "    }",
    "}",
    "",
  ];
  return lines.join("\n");
}

/** --primary-weak → scrap_primary_weak (리소스 이름) */
const snake = (pascalName: string) => "scrap_" + pascalName.replace(/([a-z0-9])([A-Z])/g, "$1_$2").toLowerCase();

export function generateAndroidColors(css: string, theme: "light" | "dark" = "light"): string {
  const colors = theme === "dark" ? darkColors(css) : parseTokens(splitThemes(css).light).colors;
  return [
    '<?xml version="1.0" encoding="utf-8"?>',
    "<!-- 자동 생성 파일이에요. src/styles/tokens.css를 고친 뒤 npm run gen:android-tokens를 돌리세요. -->",
    "<resources>",
    ...colors.map((c) => `    <color name="${snake(c.name)}">#${c.argb.slice(2)}</color>`),
    "</resources>",
    "",
  ].join("\n");
}

// node scripts/androidTokens.ts 로 직접 실행했을 때만 파일을 쓴다(테스트에서 import할 때는 쓰지 않는다)
if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename ?? "")) {
  const root = path.resolve(import.meta.dirname, "..");
  const css = fs.readFileSync(path.join(root, "src/styles/tokens.css"), "utf8");
  const target = path.join(root, ANDROID_TOKENS_PATH);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, generateAndroidTokens(css));
  const colors = path.join(root, ANDROID_COLORS_PATH);
  fs.mkdirSync(path.dirname(colors), { recursive: true });
  fs.writeFileSync(colors, generateAndroidColors(css));
  const night = path.join(root, ANDROID_NIGHT_COLORS_PATH);
  fs.mkdirSync(path.dirname(night), { recursive: true });
  fs.writeFileSync(night, generateAndroidColors(css, "dark"));
  console.log(`썼어요: ${ANDROID_TOKENS_PATH}, ${ANDROID_COLORS_PATH}, ${ANDROID_NIGHT_COLORS_PATH}`);
}
