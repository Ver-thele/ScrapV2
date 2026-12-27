import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { EMAIL_ALERT_KINDS } from "@/domain/emailAlert";
import { createMemoryRepo } from "@/server/repo/memory";
import { createSupabaseRepo } from "@/server/repo/supabase";
import type { Repo } from "@/server/repo/types";
import { newProduct } from "../helpers/products";

// SPEC §11: 메모리 구현은 항상, Supabase 구현은 SUPABASE_TEST_URL이 있을 때만 같은 테스트를 돈다.
const impls: [string, () => Repo][] = [["memory", () => createMemoryRepo()]];
const testUrl = process.env.SUPABASE_TEST_URL;
const testKey = process.env.SUPABASE_TEST_SERVICE_ROLE_KEY;
if (testUrl && testKey) {
  impls.push(["supabase", () => createSupabaseRepo({ url: testUrl, serviceRoleKey: testKey })]);
}

async function device(repo: Repo) {
  const id = randomUUID();
  await repo.devices.ensure(id);
  return id;
}

describe.each(impls)("repo 계약: emailAlerts 발송 기록 (%s)", (_name, make) => {
  it("MAIL-5 같은 상품·종류는 한 번만 잡힌다. 종류가 다르면 따로 잡힌다", async () => {
    const repo = make();
    const d = await device(repo);
    const p = await repo.products.insert(d, newProduct());
    const id = await repo.emailAlerts.claim(d, p.id, "sale_ending");
    expect(id).not.toBeNull();
    expect(await repo.emailAlerts.claim(d, p.id, "sale_ending")).toBeNull();
    expect(await repo.emailAlerts.claim(d, p.id, "saved_reminder")).not.toBeNull();
    expect(await repo.emailAlerts.findSend(id!)).toEqual({ id, deviceId: d, productId: p.id, kind: "sale_ending" });
    expect(await repo.emailAlerts.sends(d)).toHaveLength(2);
  });

  it("MAIL-5 자리를 비우면 다시 잡을 수 있고, 이미 보낸 것은 비워지지 않는다", async () => {
    const repo = make();
    const d = await device(repo);
    const p = await repo.products.insert(d, newProduct());
    const first = await repo.emailAlerts.claim(d, p.id, "sale_ending");
    await repo.emailAlerts.release(d, first!);
    const second = await repo.emailAlerts.claim(d, p.id, "sale_ending");
    expect(second).not.toBeNull();
    await repo.emailAlerts.markSent(d, second!);
    await repo.emailAlerts.release(d, second!);
    expect(await repo.emailAlerts.claim(d, p.id, "sale_ending")).toBeNull();
  });

  it("MAIL-5 없는 상품은 잡히지 않고, 상품을 영구 삭제하면 발송 기록도 사라진다", async () => {
    const repo = make();
    const d = await device(repo);
    expect(await repo.emailAlerts.claim(d, randomUUID(), "sale_ending")).toBeNull();
    const p = await repo.products.insert(d, newProduct());
    const id = await repo.emailAlerts.claim(d, p.id, "sale_ending");
    await repo.products.softDelete(d, p.id);
    await repo.products.purge(d, p.id);
    expect(await repo.emailAlerts.findSend(id!)).toBeNull();
    expect(await repo.emailAlerts.sends(d)).toEqual([]);
  });

  it("기기 분리: 다른 기기의 발송 기록은 보이지도 지워지지도 않는다", async () => {
    const repo = make();
    const [a, b] = [await device(repo), await device(repo)];
    const p = await repo.products.insert(a, newProduct());
    const id = await repo.emailAlerts.claim(a, p.id, "sale_ending");
    await repo.emailAlerts.release(b, id!);
    expect(await repo.emailAlerts.sends(b)).toEqual([]);
    expect(await repo.emailAlerts.sends(a)).toHaveLength(1);
  });

  it("MAIL-1 계정이 아닌 기기는 null이고 켜지지 않는다", async () => {
    const repo = make();
    const d = await device(repo);
    expect(await repo.emailAlerts.isOn(d)).toBeNull();
    expect(await repo.emailAlerts.set(d, true)).toBe(false);
  });
});

// accounts는 auth.users를 참조하므로 계정이 있어야 하는 것은 메모리 구현만 본다(accounts.contract.test.ts와 같다).
describe("repo 계약: emailAlerts 켜고 끄기 (memory)", () => {
  it("MAIL-1·8 켠 계정만 대상이고, 토큰으로 한 번만 꺼진다", async () => {
    const repo = createMemoryRepo();
    const [a, b] = [await device(repo), await device(repo)];
    const user = randomUUID();
    await repo.accounts.bind(a, user);
    await repo.accounts.bind(b, randomUUID());
    expect(await repo.emailAlerts.isOn(a)).toBe(false);
    expect(await repo.emailAlerts.set(a, true)).toBe(true);
    expect(await repo.emailAlerts.set(a, true)).toBe(false);
    const list = await repo.emailAlerts.recipients();
    expect(list).toMatchObject([{ deviceId: a, userId: user }]);
    expect(await repo.emailAlerts.offByToken(list[0]!.offToken)).toBe(a);
    expect(await repo.emailAlerts.offByToken(list[0]!.offToken)).toBeNull();
    expect(await repo.emailAlerts.recipients()).toEqual([]);
  });
});

describe("§8.13 0007_email_alerts 마이그레이션", () => {
  const sql = readFileSync(path.resolve(__dirname, "../../supabase/migrations/0007_email_alerts.sql"), "utf8");

  it("MAIL-5 상품·종류가 유일하고, 종류 값이 도메인과 같다", () => {
    expect(sql).toMatch(/unique \(product_id, kind\)/);
    const check = /check \(kind in \(([^)]*)\)\)/.exec(sql)![1]!;
    expect([...check.matchAll(/'([^']+)'/g)].map((m) => m[1])).toEqual([...EMAIL_ALERT_KINDS]);
  });

  it("MAIL-1 기본은 꺼짐(null), 기존 계정도 꺼진 채로 시작한다", () => {
    expect(sql).toMatch(/add column email_alerts_at timestamptz,/);
  });

  it("§5 RLS를 켜고 service_role만 쓴다", () => {
    expect(sql).toMatch(/alter table public\.email_sends enable row level security/);
    expect(sql).toMatch(/grant select, insert, update, delete on table public\.email_sends to service_role/);
    expect(sql).toMatch(/revoke all on table public\.email_sends from anon, authenticated/);
  });
});
