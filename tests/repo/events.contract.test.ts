import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { StoredEventSchema } from "@/domain/event";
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

const saved = { name: "product_saved", props: { channel: "web", kind: "link", restored: false, productId: randomUUID() } } as const;

describe.each(impls)("repo 계약: events (%s)", (_name, make) => {
  it("LOG-4 기록한 이벤트를 오래된 순으로 읽는다(도메인 스키마 통과)", async () => {
    const repo = make();
    const d = await device(repo);
    await repo.events.record(d, saved, new Date("2026-12-26T01:00:00.000Z"));
    await repo.events.record(d, { name: "shop_opened", props: { from: "photo" } }, new Date("2026-12-26T02:00:00.000Z"));
    const list = await repo.events.list(d);
    expect(list.map((e) => StoredEventSchema.parse(e))).toEqual(list);
    expect(list).toEqual([
      { name: "product_saved", props: saved.props, dedupeKey: null, occurredAt: "2026-12-26T01:00:00.000Z" },
      { name: "shop_opened", props: { from: "photo" }, dedupeKey: null, occurredAt: "2026-12-26T02:00:00.000Z" },
    ]);
  });

  it("LOG-4 같은 이벤트를 여러 번 기록하면 모두 남는다(누적 횟수)", async () => {
    const repo = make();
    const d = await device(repo);
    await repo.events.record(d, saved);
    await repo.events.record(d, saved);
    expect(await repo.events.list(d)).toHaveLength(2);
  });

  it("LOG-2·LOG-3 guest_started·signed_up은 기기마다 한 번만 남는다", async () => {
    const repo = make();
    const d = await device(repo);
    await repo.events.record(d, { name: "guest_started", props: {} });
    await repo.events.record(d, { name: "guest_started", props: {} });
    await repo.events.record(d, { name: "signed_up", props: {} });
    await repo.events.record(d, { name: "signed_up", props: {} });
    const list = await repo.events.list(d);
    expect(list.map((e) => [e.name, e.dedupeKey])).toEqual([
      ["guest_started", "guest_started"],
      ["signed_up", "signed_up"],
    ]);
  });

  it("LOG-8 다른 기기의 이벤트는 보이지 않는다", async () => {
    const repo = make();
    const a = await device(repo);
    const b = await device(repo);
    await repo.events.record(a, saved);
    expect(await repo.events.list(b)).toEqual([]);
  });

  it("LOG-4 상품을 휴지통에서 영구 삭제해도 저장 이벤트는 남는다", async () => {
    const repo = make();
    const d = await device(repo);
    const p = await repo.products.insert(d, newProduct());
    await repo.events.record(d, saved);
    await repo.products.softDelete(d, p.id);
    await repo.products.purgeTrash(d);
    expect(await repo.events.list(d)).toHaveLength(1);
  });

  it("LOG-9 계정으로 합쳐도 이벤트는 원래 기기에 남는다(사용자 수는 merged_into로 센다)", async () => {
    const repo = make();
    const phone = await device(repo);
    const home = await device(repo);
    await repo.events.record(phone, saved);
    await repo.devices.merge(phone, home);
    expect(await repo.events.list(phone)).toHaveLength(1);
    expect(await repo.events.list(home)).toEqual([]);
    expect(await repo.devices.mergedInto(phone)).toBe(home);
  });
});
