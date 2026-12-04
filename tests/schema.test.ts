import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { CATEGORY_TREE, FORMALITY, SEASONS, SOURCES, STATUSES } from "@/domain/product";

const sql = readFileSync(path.resolve(__dirname, "../supabase/migrations/0001_init.sql"), "utf8");

function quoted(s: string) {
  return [...s.matchAll(/'([^']*)'/g)].map((m) => m[1]);
}
/** `constraint <name> check (...)`의 괄호 안을 짝 맞춰 잘라 낸다. */
function checkBody(name: string) {
  const head = `constraint ${name} check `;
  const start = sql.indexOf(head);
  expect(start, `${name} 제약이 없어요`).toBeGreaterThan(-1);
  const open = start + head.length;
  let depth = 0;
  for (let i = open; i < sql.length; i++) {
    if (sql[i] === "(") depth++;
    else if (sql[i] === ")" && --depth === 0) return sql.slice(open, i + 1);
  }
  throw new Error(`${name} 괄호가 맞지 않아요`);
}

describe("§5 마이그레이션 ↔ 도메인 상수", () => {
  it("§5 source check = SOURCES (wconcept 포함)", () => {
    expect(new Set(quoted(checkBody("products_source_check")))).toEqual(new Set(SOURCES));
    expect(SOURCES).toContain("wconcept");
  });

  it("§5 status check = STATUSES", () => {
    expect(new Set(quoted(checkBody("products_status_check")))).toEqual(new Set(STATUSES));
  });

  it("§5 formality check = FORMALITY", () => {
    expect(new Set(quoted(checkBody("products_formality_check")))).toEqual(new Set(FORMALITY));
  });

  it("§5 season check = SEASONS", () => {
    expect(new Set(quoted(checkBody("products_season_check")))).toEqual(new Set(SEASONS));
  });

  it("§5 카테고리 (대분류, 소분류) 쌍 check = CATEGORY_TREE", () => {
    const body = checkBody("products_category_check");
    const pairs = [...body.matchAll(/\('([^']+)',\s*'([^']+)'\)/g)].map((m) => `${m[1]}>${m[2]}`);
    const expected = Object.entries(CATEGORY_TREE).flatMap(([main, subs]) => subs.map((s) => `${main}>${s}`));
    expect(new Set(pairs)).toEqual(new Set(expected));
    expect(pairs.length).toBe(expected.length);
  });

  it("§5 다섯 테이블 모두 RLS를 켜고 정책은 없다", () => {
    for (const t of ["devices", "products", "triggers", "alert_dismissals", "analysis_log"]) {
      expect(sql).toMatch(new RegExp(`alter table public\\.${t} enable row level security`));
    }
    expect(sql.toLowerCase()).not.toContain("create policy");
  });

  it("§5 thumbnails 버킷은 private", () => {
    expect(sql).toMatch(/'thumbnails',\s*'thumbnails',\s*false/);
  });
});

describe("§5 0002_grants: 서버만 접근", () => {
  const grants = readFileSync(path.resolve(__dirname, "../supabase/migrations/0002_grants.sql"), "utf8");
  const tables = ["devices", "products", "triggers", "alert_dismissals", "analysis_log"];

  it("§5 service_role에 다섯 테이블 읽기·쓰기 권한", () => {
    const start = grants.indexOf("grant select, insert, update, delete");
    const grant = grants.slice(start, grants.indexOf("to service_role;", start));
    for (const t of tables) expect(grant).toContain(`public.${t}`);
  });

  it("§5 anon·authenticated는 권한을 뺀다", () => {
    const revoke = grants.slice(grants.indexOf("revoke all"));
    for (const t of tables) expect(revoke).toContain(`public.${t}`);
    expect(revoke).toMatch(/from anon, authenticated;/);
  });
});

describe("§5 카테고리 분류표는 이전 contracts/product.ts 그대로", () => {
  it("§5 대분류 8개, 순서 고정", () => {
    expect(Object.keys(CATEGORY_TREE)).toEqual(["상의", "하의", "아우터", "원피스", "신발", "가방", "액세서리", "기타"]);
  });
  it("§5 소분류", () => {
    expect(CATEGORY_TREE).toEqual({
      상의: ["니트", "티셔츠", "셔츠", "맨투맨/후드"],
      하의: ["데님", "슬랙스", "팬츠", "스커트"],
      아우터: ["코트", "자켓", "패딩", "가디건"],
      원피스: ["원피스"],
      신발: ["구두", "단화", "스니커즈", "부츠"],
      가방: ["백팩", "숄더/토트", "크로스"],
      액세서리: ["모자", "목도리/장갑", "주얼리", "벨트"],
      기타: ["기타"],
    });
  });
});
