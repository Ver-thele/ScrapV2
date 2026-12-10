import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

export interface FetchedPage {
  finalUrl: string;
  html: string;
}
export type PageFetcher = (url: string) => Promise<FetchedPage>;

const MAX_BYTES = 2_000_000;
const TIMEOUT_MS = 12_000;
const MAX_REDIRECTS = 5;

export class PageFetchError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PageFetchError";
  }
}
/** 사이트가 자동 접근을 허용하지 않음 (robots.txt 불허, 401/403/429 응답) */
export class BlockedBySiteError extends PageFetchError {
  constructor(message: string) {
    super(message);
    this.name = "BlockedBySiteError";
  }
}

/**
 * EXT-1: 링크로 읽을 수 없다고 알려진 쇼핑몰. 웹 페치로도 재시도하지 않고 바로 스크린샷을 안내한다.
 * (BlockedBySiteError를 상속하지 않는다. 상속하면 분석기가 웹 페치로 넘긴다)
 */
export class UnsupportedSiteError extends PageFetchError {
  constructor(message: string) {
    super(message);
    this.name = "UnsupportedSiteError";
  }
}

/**
 * EXT-1 쿠팡: Akamai가 우리 서버 요청을 403으로 막는다. 네이버 쇼핑: robots.txt가 * 와 ClaudeBot을 Disallow: / 로 막는다.
 * 짧은 주소(naver.me 등)는 열어 본 뒤 리다이렉트 도착지에서 다시 판정한다.
 */
const UNSUPPORTED_SITES: Array<{ label: string; hosts: string[] }> = [
  { label: "쿠팡", hosts: ["coupang.com", "coupa.ng"] },
  { label: "네이버 쇼핑", hosts: ["smartstore.naver.com", "brand.naver.com", "shopping.naver.com", "shoppinglive.naver.com"] },
];

/** 링크로 읽을 수 없는 쇼핑몰이면 안내 문장, 아니면 null. */
export function unsupportedSiteMessage(rawUrl: string): string | null {
  let host: string;
  try {
    host = new URL(rawUrl).hostname.toLowerCase();
  } catch {
    return null;
  }
  const site = UNSUPPORTED_SITES.find((s) => s.hosts.some((d) => host === d || host.endsWith("." + d)));
  return site ? `${site.label}은 링크로 불러올 수 없어요. 상품 화면을 스크린샷으로 추가해 주세요.` : null;
}

/** robots.txt에 쓰일 우리 봇의 이름 */
export const BOT_TOKEN = "PulseScrapBot";
const USER_AGENT = `Mozilla/5.0 (compatible; ${BOT_TOKEN}/0.1)`;

/**
 * robots.txt 규칙 판정 (가장 구체적인(긴) 경로 규칙이 이기고, 같으면 Allow).
 * 우리 봇 이름이 적힌 그룹이 있으면 그것을, 없으면 * 그룹을 따른다.
 */
export function isAllowedByRobots(robotsTxt: string, agent: string, path: string): boolean {
  type Group = { agents: string[]; rules: Array<{ allow: boolean; path: string }> };
  const groups: Group[] = [];
  let cur: Group | null = null;
  let lastWasAgent = false;
  for (const raw of robotsTxt.split(/\r?\n/)) {
    const line = raw.replace(/#.*$/, "").trim();
    const m = /^([a-z-]+)\s*:\s*(.*)$/i.exec(line);
    if (!m) continue;
    const field = m[1]!.toLowerCase();
    const value = m[2]!.trim();
    if (field === "user-agent") {
      if (!cur || !lastWasAgent) {
        cur = { agents: [], rules: [] };
        groups.push(cur);
      }
      cur.agents.push(value.toLowerCase());
      lastWasAgent = true;
    } else if ((field === "allow" || field === "disallow") && cur) {
      lastWasAgent = false;
      if (value) cur.rules.push({ allow: field === "allow", path: value });
    } else {
      lastWasAgent = false;
    }
  }
  const a = agent.toLowerCase();
  const group = groups.find((g) => g.agents.some((x) => x !== "*" && a.includes(x))) ?? groups.find((g) => g.agents.includes("*"));
  if (!group) return true;
  let best: { allow: boolean; len: number } | null = null;
  for (const r of group.rules) {
    const re = new RegExp("^" + r.path.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\\\$$/, "$"));
    if (re.test(path) && (!best || r.path.length > best.len || (r.path.length === best.len && r.allow))) {
      best = { allow: r.allow, len: r.path.length };
    }
  }
  return best ? best.allow : true;
}

/**
 * robots.txt 검사를 건너뛸 쇼핑몰(사용자가 약관 위험을 감수하기로 한 곳).
 * 무신사는 허용 명단에 없는 봇을 전부 Disallow: / 로 막지만, 서버 응답 자체는 200이다.
 * (브라우저 UA로 위장하면 오히려 봇 탐지에 걸려 403이 나오므로 UA는 바꾸지 않는다)
 */
const ROBOTS_IGNORED_HOSTS = ["musinsa.com"];

export function skipsRobots(u: URL): boolean {
  const h = u.hostname.toLowerCase();
  return ROBOTS_IGNORED_HOSTS.some((d) => h === d || h.endsWith("." + d));
}

async function robotsAllows(u: URL): Promise<boolean> {
  if (skipsRobots(u)) return true;
  try {
    const res = await fetch(`${u.origin}/robots.txt`, {
      redirect: "follow",
      signal: AbortSignal.timeout(5_000),
      headers: { "user-agent": USER_AGENT },
    });
    if (!res.ok) return true; // robots.txt가 없거나 읽을 수 없으면 제한 없음으로 본다
    return isAllowedByRobots((await res.text()).slice(0, 200_000), BOT_TOKEN, u.pathname + u.search);
  } catch {
    return true;
  }
}

/** 서버가 내부망/로컬 주소를 대신 열어 주지 않도록(SSRF) 사설·예약 주소를 막는다 */
export function isPrivateAddress(ip: string): boolean {
  const v = ip.toLowerCase();
  if (v.startsWith("::ffff:")) return isPrivateAddress(v.slice(7));
  if (isIP(v) === 6) {
    return v === "::1" || v === "::" || v.startsWith("fc") || v.startsWith("fd") || v.startsWith("fe8") || v.startsWith("fe9") || v.startsWith("fea") || v.startsWith("feb");
  }
  const p = v.split(".").map(Number);
  if (p.length !== 4 || p.some((n) => Number.isNaN(n))) return true;
  const [a, b] = p as [number, number, number, number];
  return (
    a === 0 || a === 10 || a === 127 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224
  );
}

async function assertPublicHttpUrl(raw: string): Promise<URL> {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    throw new PageFetchError("올바른 링크가 아니에요.");
  }
  if (u.protocol !== "http:" && u.protocol !== "https:") throw new PageFetchError("http/https 링크만 저장할 수 있어요.");
  const host = u.hostname.replace(/^\[|\]$/g, "");
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal")) {
    throw new PageFetchError("이 주소는 열 수 없어요.");
  }
  const addrs = isIP(host) ? [host] : (await lookup(host, { all: true }).catch(() => [])).map((a) => a.address);
  if (!addrs.length) throw new PageFetchError("주소를 찾지 못했어요. 링크를 다시 확인해 주세요.");
  if (addrs.some(isPrivateAddress)) throw new PageFetchError("이 주소는 열 수 없어요.");
  return u;
}

async function readCapped(res: Response): Promise<string> {
  if (!res.body) return "";
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.length;
    if (total > MAX_BYTES) {
      await reader.cancel();
      break; // 너무 큰 페이지는 앞부분만 사용
    }
    chunks.push(value);
  }
  return new TextDecoder("utf-8").decode(Buffer.concat(chunks));
}

/** 링크의 HTML을 가져온다. 리다이렉트마다 주소를 다시 검사한다 */
export const fetchPage: PageFetcher = async (rawUrl) => {
  let parsed = await assertPublicHttpUrl(rawUrl);
  let url = parsed.toString();
  for (let i = 0; i <= MAX_REDIRECTS; i++) {
    const unsupported = unsupportedSiteMessage(url);
    if (unsupported) throw new UnsupportedSiteError(unsupported);
    if (!(await robotsAllows(parsed))) {
      throw new BlockedBySiteError("이 쇼핑몰은 자동 불러오기를 허용하지 않아요.");
    }
    let res: Response;
    try {
      res = await fetch(url, {
        redirect: "manual",
        signal: AbortSignal.timeout(TIMEOUT_MS),
        headers: {
          "user-agent": USER_AGENT,
          accept: "text/html,application/xhtml+xml",
          "accept-language": "ko-KR,ko;q=0.9",
        },
      });
    } catch {
      throw new PageFetchError("페이지를 불러오지 못했어요. 잠시 후 다시 시도하거나 스크린샷으로 추가해 보세요.");
    }
    if (res.status >= 300 && res.status < 400 && res.headers.get("location")) {
      parsed = await assertPublicHttpUrl(new URL(res.headers.get("location")!, url).toString());
      url = parsed.toString();
      continue;
    }
    if (res.status === 401 || res.status === 403 || res.status === 429) {
      throw new BlockedBySiteError(`이 쇼핑몰이 자동 불러오기를 막았어요 (응답 ${res.status}).`);
    }
    if (!res.ok) {
      throw new PageFetchError(`페이지를 열 수 없어요 (응답 ${res.status}). 스크린샷으로 추가해 보세요.`);
    }
    return { finalUrl: url, html: await readCapped(res) };
  }
  throw new PageFetchError("링크가 너무 많이 이동해서 열 수 없어요.");
};
