import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { CATEGORY_TREE, FORMALITY, SEASONS, SOURCES, STATUSES } from "@/domain/product";

const sql = readFileSync(path.resolve(__dirname, "../supabase/migrations/0001_init.sql"), "utf8");
/** 0003_mvp: 분류표 제약 교체(EXT-2 쇼핑 전반) + 일정 해석 칸(SCH-1). */
const sql3 = readFileSync(path.resolve(__dirname, "../supabase/migrations/0003_mvp.sql"), "utf8");

function quoted(s: string) {
  return [...s.matchAll(/'([^']*)'/g)].map((m) => m[1]);
}
/** `constraint <name> check (...)`의 괄호 안을 짝 맞춰 잘라 낸다. */
function checkBody(name: string, src: string = sql) {
  const head = `constraint ${name} check `;
  const start = src.indexOf(head);
  expect(start, `${name} 제약이 없어요`).toBeGreaterThan(-1);
  const open = start + head.length;
  let depth = 0;
  for (let i = open; i < src.length; i++) {
    if (src[i] === "(") depth++;
    else if (src[i] === ")" && --depth === 0) return src.slice(open, i + 1);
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

  it("§5 EXT-2 0003의 카테고리 (대분류, 소분류) 쌍 check = CATEGORY_TREE", () => {
    expect(sql3).toMatch(/drop constraint (if exists )?products_category_check/);
    const body = checkBody("products_category_check", sql3);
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

describe("§5 EXT-2 카테고리 분류표: 패션 8개 + 쇼핑 전반 5개", () => {
  it("§5 대분류 13개, 순서 고정(기타는 맨 끝)", () => {
    expect(Object.keys(CATEGORY_TREE)).toEqual([
      "상의", "하의", "아우터", "원피스", "신발", "가방", "액세서리",
      "뷰티", "식품", "디지털·가전", "리빙", "취미·스포츠", "기타",
    ]);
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
      뷰티: ["스킨케어", "메이크업", "헤어/바디", "향수"],
      식품: ["신선식품", "가공식품", "음료/간식", "건강식품"],
      "디지털·가전": ["휴대폰/태블릿", "컴퓨터", "음향", "생활가전"],
      리빙: ["가구", "주방", "생활용품", "인테리어"],
      "취미·스포츠": ["운동", "캠핑/아웃도어", "도서/문구", "게임/취미"],
      기타: ["기타"],
    });
  });
  it("§5 대분류 이름에는 '/'가 없다(폴더 주소 /saved/<대분류>에 그대로 들어간다)", () => {
    for (const main of Object.keys(CATEGORY_TREE)) expect(main).not.toContain("/");
  });
  it("SCH-1 0003은 triggers.interpretation jsonb(null 허용)를 더한다", () => {
    expect(sql3).toMatch(/alter table public\.triggers\s+add column if not exists interpretation jsonb/);
  });
});
