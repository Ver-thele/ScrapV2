/** 의존성 없이 쇼핑몰 상품 페이지 HTML에서 단서(메타 태그, JSON-LD, 본문 텍스트)를 뽑는다 */

export interface ParsedPage {
  title: string | null;
  og: Record<string, string>;
  /** JSON-LD의 Product 객체 (있으면) */
  jsonLdProduct: Record<string, unknown> | null;
  /** Next.js 등이 심어 둔 초기 데이터 (잘라낸 원문) */
  embeddedJson: string | null;
  text: string;
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
export function decodeEntities(s: string): string {
  return s
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&([a-z]+);/gi, (m, n) => ENTITIES[n.toLowerCase()] ?? m);
}

function metaTags(html: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const tag of html.match(/<meta\b[^>]*>/gi) ?? []) {
    const key = /(?:property|name)\s*=\s*["']([^"']+)["']/i.exec(tag)?.[1];
    const content = /content\s*=\s*"([^"]*)"|content\s*=\s*'([^']*)'/i.exec(tag);
    const value = content?.[1] ?? content?.[2];
    if (key && value !== undefined && !(key in out)) out[key.toLowerCase()] = decodeEntities(value).trim();
  }
  return out;
}

function findProduct(node: unknown): Record<string, unknown> | null {
  if (Array.isArray(node)) {
    for (const n of node) {
      const f = findProduct(n);
      if (f) return f;
    }
    return null;
  }
  if (node && typeof node === "object") {
    const o = node as Record<string, unknown>;
    const t = o["@type"];
    if (t === "Product" || (Array.isArray(t) && t.includes("Product"))) return o;
    return findProduct(o["@graph"]);
  }
  return null;
}

function jsonLd(html: string): Record<string, unknown> | null {
  const re = /<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  for (let m = re.exec(html); m; m = re.exec(html)) {
    try {
      const found = findProduct(JSON.parse(m[1]!));
      if (found) return found;
    } catch {
      /* 깨진 JSON-LD는 무시 */
    }
  }
  return null;
}

export function visibleText(html: string): string {
  const body = html
    .replace(/<(script|style|noscript|svg|template)\b[\s\S]*?<\/\1>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<\/(p|div|li|h[1-6]|tr|br|section|article)>|<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, " ");
  return decodeEntities(body)
    .replace(/[ \t\f\v]+/g, " ")
    .replace(/\s*\n\s*/g, "\n")
    .trim();
}

export function parsePage(html: string): ParsedPage {
  const next = /<script\b[^>]*id\s*=\s*["']__NEXT_DATA__["'][^>]*>([\s\S]*?)<\/script>/i.exec(html)?.[1] ?? null;
  const title = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1];
  return {
    title: title ? decodeEntities(title).replace(/\s+/g, " ").trim() : null,
    og: metaTags(html),
    jsonLdProduct: jsonLd(html),
    embeddedJson: next ? next.trim() : null,
    text: visibleText(html),
  };
}

/** JSON-LD offers에서 판매가(숫자)를 꺼낸다. 여러 개면 가장 낮은 값 */
export function jsonLdPrice(p: Record<string, unknown> | null): number | null {
  if (!p) return null;
  const offers = ([] as unknown[]).concat(p["offers"] ?? []);
  const prices: number[] = [];
  for (const o of offers) {
    if (!o || typeof o !== "object") continue;
    const rec = o as Record<string, unknown>;
    for (const k of ["price", "lowPrice"]) {
      const n = Number(String(rec[k] ?? "").replace(/,/g, ""));
      if (Number.isFinite(n) && n > 0) prices.push(n);
    }
  }
  return prices.length ? Math.min(...prices) : null;
}

export function jsonLdImage(p: Record<string, unknown> | null): string | null {
  const img = p?.["image"];
  const first = Array.isArray(img) ? img[0] : img;
  if (typeof first === "string") return first;
  if (first && typeof first === "object" && typeof (first as { url?: unknown }).url === "string") return (first as { url: string }).url;
  return null;
}

/** LLM에 넘길 근거 자료를 만든다 (길이 제한) */
export function buildContext(page: ParsedPage, url: string): string {
  const parts: string[] = [`URL: ${url}`];
  if (page.title) parts.push(`<title>: ${page.title}`);
  const og = Object.entries(page.og).filter(([k]) => /^(og:|product:|twitter:title|description)/.test(k));
  if (og.length) parts.push("메타 태그:\n" + og.map(([k, v]) => `${k} = ${v}`).join("\n"));
  if (page.jsonLdProduct) parts.push("JSON-LD Product:\n" + JSON.stringify(page.jsonLdProduct).slice(0, 6000));
  if (page.embeddedJson) parts.push("페이지 내장 데이터(일부):\n" + page.embeddedJson.slice(0, 14000));
  // EXT-3: JSON-LD에 상품 정보가 있으면 본문은 조금만 넘긴다(입력이 줄어 응답이 빨라진다)
  parts.push("본문 텍스트(일부):\n" + page.text.slice(0, page.jsonLdProduct ? 3000 : 9000));
  return parts.join("\n\n");
}
