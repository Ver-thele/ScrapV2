import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { ONCE_PER_DEVICE } from "@/domain/event";

/** SPEC §5·§8.12 0006_events 마이그레이션. */
const sql = readFileSync(path.resolve(__dirname, "../supabase/migrations/0006_events.sql"), "utf8");

describe("§8.12 0006_events", () => {
  it("LOG-9 events 테이블: 기기 외래키, 이름·props·dedupe_key·발생 시각", () => {
    expect(sql).toMatch(/create table public\.events/);
    expect(sql).toMatch(/device_id uuid not null references public\.devices\(id\)/);
    for (const col of ["name text not null", "props jsonb not null", "dedupe_key text", "occurred_at timestamptz not null"]) {
      expect(sql).toContain(col);
    }
  });

  it("LOG-2·LOG-3 unique(device_id, dedupe_key)로 한 번만 센다", () => {
    expect(sql).toMatch(/unique \(device_id, dedupe_key\)/);
  });

  it("LOG-8 RLS를 켜고 service_role만 쓴다(anon·authenticated 권한 없음)", () => {
    expect(sql).toMatch(/alter table public\.events enable row level security/);
    expect(sql).toMatch(/grant select, insert on table public\.events to service_role/);
    expect(sql).toMatch(/revoke all on table public\.events from anon, authenticated/);
  });

  it("LOG-9 지난 기록 채우기는 backfill 표시를 달고, dedupe_key는 도메인과 같다", () => {
    expect(sql).toContain(`'backfill', true`);
    for (const key of Object.values(ONCE_PER_DEVICE)) expect(sql).toContain(`'${key}'`);
    expect(sql).toMatch(/'product_saved'/);
  });
});
