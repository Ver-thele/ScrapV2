import type { ExtractedProduct } from "@/domain/product";

/**
 * 쇼핑몰 도메인. 출처 판정(§5 source, M8)과 EXT-1 "링크로 읽을 수 없는 쇼핑몰" 판정이 같은 목록을 쓴다.
 * 그 도메인이거나 하위 도메인이면 맞다(notcoupang.com 같은 비슷한 이름은 아니다).
 */
export const COUPANG_HOSTS = ["coupang.com", "coupa.ng"] as const;
export const NAVER_SHOPPING_HOSTS = ["smartstore.naver.com", "brand.naver.com", "shopping.naver.com", "shoppinglive.naver.com"] as const;

/** 링크 상품의 출처. screenshot은 링크가 없는 상품만 쓰므로 여기서 나오지 않는다(CARD-7이 이 값으로 출처를 바꾼다). */
type LinkSource = Exclude<ExtractedProduct["source"], "screenshot">;

const SOURCE_HOSTS: Array<{ source: LinkSource; hosts: readonly string[] }> = [
  { source: "musinsa", hosts: ["musinsa.com"] },
  { source: "29cm", hosts: ["29cm.co.kr"] },
  { source: "wconcept", hosts: ["wconcept.co.kr"] },
  { source: "coupang", hosts: COUPANG_HOSTS },
  { source: "naver", hosts: NAVER_SHOPPING_HOSTS },
];

export function hostMatches(host: string, domains: readonly string[]): boolean {
  return domains.some((d) => host === d || host.endsWith("." + d));
}

/** 링크 상품의 출처. 짧은 주소는 도착 주소(finalUrl)를 넘겨야 맞게 나온다. 잘못된 주소·모르는 쇼핑몰은 other. */
export function sourceOfUrl(url: string): LinkSource {
  let host: string;
  try {
    host = new URL(url).hostname.toLowerCase();
  } catch {
    return "other";
  }
  return SOURCE_HOSTS.find((s) => hostMatches(host, s.hosts))?.source ?? "other";
}
