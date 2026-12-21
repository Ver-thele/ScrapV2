import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { createMemoryRepo } from "@/server/repo/memory";
import { createSupabaseRepo } from "@/server/repo/supabase";
import { AccountConflictError, type Repo } from "@/server/repo/types";
import { newProduct, screenshotProduct } from "../helpers/products";

// SPEC §11: 메모리 구현은 항상, Supabase 구현은 SUPABASE_TEST_URL이 있을 때만.
// accounts는 auth.users를 참조하므로 Supabase 계약 테스트는 기기 합치기(devices.merge)만 같은 테스트를 돈다.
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

const WEBP = new Uint8Array([0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4]);

describe("repo 계약: accounts (memory)", () => {
  it("ACC-3 처음 묶으면 그 기기가 계정 저장함이 된다", async () => {
    const repo = createMemoryRepo();
    const d = await device(repo);
    const user = randomUUID();
    expect(await repo.accounts.deviceOf(d, user)).toBeNull();
    expect(await repo.accounts.bind(d, user)).toBe(d);
    expect(await repo.accounts.deviceOf(d, user)).toBe(d);
    expect(await repo.accounts.userOf(d)).toBe(user);
  });

  it("ACC-3 계정에 이미 저장함이 있으면 바꾸지 않고 그 기기를 돌려준다(먼저 묶인 쪽이 이긴다)", async () => {
    const repo = createMemoryRepo();
    const [a, b] = [await device(repo), await device(repo)];
    const user = randomUUID();
    await repo.accounts.bind(a, user);
    expect(await repo.accounts.bind(b, user)).toBe(a);
    expect(await repo.accounts.userOf(b)).toBeNull();
  });

  it("ACC-3 다른 계정의 저장함은 묶을 수 없다", async () => {
    const repo = createMemoryRepo();
    const d = await device(repo);
    await repo.accounts.bind(d, randomUUID());
    await expect(repo.accounts.bind(d, randomUUID())).rejects.toBeInstanceOf(AccountConflictError);
  });
});

describe.each(impls)("repo 계약: devices.merge (%s)", (_name, make) => {
  it("ACC-4 상품(휴지통 포함)·일정·확인한 알림을 옮기고 옛 기기는 계정 저장함을 가리킨다", async () => {
    const repo = make();
    const [from, to] = [await device(repo), await device(repo)];
    const kept = await repo.products.insert(from, newProduct());
    const trashed = await repo.products.insert(from, newProduct());
    await repo.products.softDelete(from, trashed.id);
    await repo.triggers.insert(from, { text: "결혼식", title: "결혼식", date: "2027-01-20", notifyOn: "2027-01-13" });
    await repo.dismissals.add(from, "mb:a");
    await repo.dismissals.add(to, "mb:b");

    const result = await repo.devices.merge(from, to);

    expect(result).toEqual({ products: 2, triggers: 1 });
    expect((await repo.products.list(to)).map((p) => p.id)).toContain(kept.id);
    expect((await repo.products.listTrash(to)).map((p) => p.id)).toContain(trashed.id);
    expect(await repo.products.list(from)).toEqual([]);
    expect(await repo.products.get(from, kept.id)).toBeNull();
    expect((await repo.triggers.list(to)).map((t) => t.title)).toEqual(["결혼식"]);
    expect(await repo.triggers.list(from)).toEqual([]);
    expect((await repo.dismissals.listKeys(to)).sort()).toEqual(["mb:a", "mb:b"]);
    expect(await repo.dismissals.listKeys(from)).toEqual([]);
    expect(await repo.devices.mergedInto(from)).toBe(to);
    expect(await repo.devices.mergedInto(to)).toBeNull();
  });

  it("ACC-4 같은 링크는 계정 저장함 것을 남기고 옮기는 쪽 것은 지운다", async () => {
    const repo = make();
    const [from, to] = [await device(repo), await device(repo)];
    const url = `https://www.musinsa.com/products/dup-${randomUUID()}`;
    const mine = await repo.products.insert(to, newProduct({ url, name: "계정 쪽" }));
    await repo.products.insert(from, newProduct({ url, name: "기기 쪽" }));

    expect((await repo.devices.merge(from, to)).products).toBe(0);
    const list = await repo.products.list(to);
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ id: mine.id, name: "계정 쪽" });
  });

  it("ACC-4 스크린샷 썸네일도 계정 저장함 폴더로 옮겨 그대로 보인다", async () => {
    const repo = make();
    const [from, to] = [await device(repo), await device(repo)];
    const path = await repo.images.save(from, WEBP);
    const shot = await repo.products.insert(from, screenshotProduct({ imagePath: path }));
    const name = path.slice(path.indexOf("/") + 1);

    await repo.devices.merge(from, to);

    const moved = await repo.products.get(to, shot.id);
    expect(moved?.imageUrl).toBe(`/api/images/${name}`);
    expect(await repo.images.read(to, name)).toEqual(WEBP);
    expect(await repo.images.read(from, name)).toBeNull();
  });

  it("ACC-4 이미 다른 기기를 가리키던 기기도 새 저장함을 따라간다", async () => {
    const repo = make();
    const [a, b, c] = [await device(repo), await device(repo), await device(repo)];
    await repo.devices.merge(a, b);
    await repo.devices.merge(b, c);
    expect(await repo.devices.mergedInto(a)).toBe(c);
    expect(await repo.devices.mergedInto(b)).toBe(c);
  });

  it("ACC-4 같은 기기끼리는 아무것도 하지 않는다", async () => {
    const repo = make();
    const d = await device(repo);
    await repo.products.insert(d, newProduct());
    expect(await repo.devices.merge(d, d)).toEqual({ products: 0, triggers: 0 });
    expect(await repo.devices.mergedInto(d)).toBeNull();
    expect(await repo.products.list(d)).toHaveLength(1);
  });
});
