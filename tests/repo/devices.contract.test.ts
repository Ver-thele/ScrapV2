import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { createMemoryRepo } from "@/server/repo/memory";
import { createSupabaseRepo } from "@/server/repo/supabase";
import type { Repo } from "@/server/repo/types";

// SPEC §11: 메모리 구현은 항상, Supabase 구현은 SUPABASE_TEST_URL이 있을 때만 같은 테스트를 돈다.
const impls: [string, () => Repo][] = [["memory", () => createMemoryRepo()]];
const testUrl = process.env.SUPABASE_TEST_URL;
const testKey = process.env.SUPABASE_TEST_SERVICE_ROLE_KEY;
if (testUrl && testKey) {
  impls.push(["supabase", () => createSupabaseRepo({ url: testUrl, serviceRoleKey: testKey })]);
}

const DAY = 24 * 60 * 60 * 1000;

describe.each(impls)("repo 계약: devices (%s)", (_name, make) => {
  it("§4 처음 보는 기기는 행을 만든다", async () => {
    const repo = make();
    const id = randomUUID();
    expect(await repo.devices.exists(id)).toBe(false);
    await repo.devices.ensure(id);
    expect(await repo.devices.exists(id)).toBe(true);
  });

  it("§4 ensure를 여러 번 불러도 한 줄", async () => {
    const repo = make();
    const id = randomUUID();
    await repo.devices.ensure(id);
    await repo.devices.ensure(id);
    const d = await repo.devices.get(id);
    expect(d?.id).toBe(id);
  });

  it("§4 last_seen_at은 하루 한 번만 갱신", async () => {
    const repo = make();
    const id = randomUUID();
    const t0 = new Date(Date.now() - 3 * DAY);
    await repo.devices.ensure(id, t0);
    const first = await repo.devices.get(id);

    await repo.devices.ensure(id, new Date(t0.getTime() + 2 * 60 * 60 * 1000)); // 2시간 뒤
    expect((await repo.devices.get(id))?.lastSeenAt).toBe(first?.lastSeenAt);

    const t2 = new Date(t0.getTime() + DAY + 60 * 1000); // 하루 넘게 뒤
    await repo.devices.ensure(id, t2);
    expect((await repo.devices.get(id))?.lastSeenAt).toBe(t2.toISOString());
  });

  it("§4 없는 기기는 get이 null", async () => {
    const repo = make();
    expect(await repo.devices.get(randomUUID())).toBeNull();
  });
});
