import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { createMemoryRepo } from "@/server/repo/memory";
import { createSupabaseRepo } from "@/server/repo/supabase";
import type { Repo } from "@/server/repo/types";
import { newProduct } from "../helpers/products";

const impls: [string, () => Repo][] = [["memory", () => createMemoryRepo()]];
const testUrl = process.env.SUPABASE_TEST_URL;
const testKey = process.env.SUPABASE_TEST_SERVICE_ROLE_KEY;
if (testUrl && testKey) {
  impls.push(["supabase", () => createSupabaseRepo({ url: testUrl, serviceRoleKey: testKey })]);
}

async function twoDevices(repo: Repo) {
  const a = randomUUID();
  const b = randomUUID();
  await repo.devices.ensure(a);
  await repo.devices.ensure(b);
  return [a, b] as const;
}

describe.each(impls)("기기 분리 (%s)", (_name, make) => {
  it("기기 분리 A 기기 상품을 B 기기로 조회·수정·삭제할 수 없다", async () => {
    const repo = make();
    const [a, b] = await twoDevices(repo);
    const p = await repo.products.insert(a, newProduct());

    expect(await repo.products.list(b)).toEqual([]);
    expect(await repo.products.get(b, p.id)).toBeNull();
    expect(await repo.products.findByUrl(b, p.url!)).toBeNull();
    expect(await repo.products.update(b, p.id, { status: "purchased" })).toBeNull();
    expect(await repo.products.softDelete(b, p.id)).toBeNull();
    expect(await repo.products.restore(b, p.id)).toBeNull();

    const still = await repo.products.get(a, p.id);
    expect(still?.status).toBe("saved");
    expect(still?.deletedAt).toBeNull();
  });

  it("기기 분리 B 기기는 A 기기의 휴지통을 보거나 복원·영구 삭제·비우기·무조건 살 것 변경을 할 수 없다", async () => {
    const repo = make();
    const [a, b] = await twoDevices(repo);
    const path = await repo.images.save(a, new Uint8Array([1, 2, 3]));
    const p = await repo.products.insert(a, newProduct({ source: "screenshot", url: null, imageUrl: null, imagePath: path }));
    await repo.products.softDelete(a, p.id);

    expect(await repo.products.listTrash(b)).toEqual([]);
    expect(await repo.products.countTrash(b)).toBe(0);
    expect(await repo.products.purge(b, p.id)).toBeNull();
    expect((await repo.products.purgeTrash(b)).count).toBe(0);
    expect((await repo.products.purgeTrash(b, new Date(Date.now() + 1e9).toISOString())).count).toBe(0);
    expect(await repo.products.update(b, p.id, { mustBuy: true, mustBuyNote: "x", mustBuyAt: new Date().toISOString() })).toBeNull();

    const still = await repo.products.get(a, p.id);
    expect(still?.deletedAt).not.toBeNull();
    expect(still?.mustBuy).toBe(false);
    expect(await repo.products.countTrash(a)).toBe(1);
  });

  it("기기 분리 같은 링크를 다른 기기도 담을 수 있다", async () => {
    const repo = make();
    const [a, b] = await twoDevices(repo);
    const input = newProduct();
    await repo.products.insert(a, input);
    await expect(repo.products.insert(b, input)).resolves.toMatchObject({ url: input.url });
  });

  it("기기 분리 A 기기 썸네일을 B 기기로 읽거나 지울 수 없다", async () => {
    const repo = make();
    const [a, b] = await twoDevices(repo);
    const path = await repo.images.save(a, new Uint8Array([1, 2, 3]));
    const name = path.split("/")[1]!;
    expect(await repo.images.read(b, name)).toBeNull();
    await repo.images.remove(b, path);
    expect(await repo.images.read(a, name)).not.toBeNull();
  });
});
