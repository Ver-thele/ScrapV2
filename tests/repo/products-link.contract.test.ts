import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { createMemoryRepo } from "@/server/repo/memory";
import { createSupabaseRepo } from "@/server/repo/supabase";
import { DuplicateUrlError, type Repo } from "@/server/repo/types";
import { newProduct, screenshotProduct } from "../helpers/products";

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

describe.each(impls)("repo 계약: products 링크 바꾸기 (%s)", (_name, make) => {
  it("CARD-7 스크린샷 상품에 링크를 넣으면 url과 출처가 함께 바뀌고 나머지는 그대로다", async () => {
    const repo = make();
    const d = await device(repo);
    const shot = await repo.products.insert(d, screenshotProduct());
    const url = `https://www.musinsa.com/products/link-${randomUUID()}`;
    const p = await repo.products.update(d, shot.id, { link: { url, source: "musinsa" } });
    expect(p).toMatchObject({ url, source: "musinsa", name: shot.name, price: shot.price, imageUrl: shot.imageUrl });
    expect(await repo.products.findByUrl(d, url)).toMatchObject({ id: shot.id });
  });

  it("CARD-7 같은 기기의 다른 상품(휴지통 포함)이 쓰는 링크면 DuplicateUrlError", async () => {
    const repo = make();
    const d = await device(repo);
    const taken = await repo.products.insert(d, newProduct());
    const trashed = await repo.products.insert(d, newProduct());
    await repo.products.softDelete(d, trashed.id);
    const shot = await repo.products.insert(d, screenshotProduct());
    await expect(repo.products.update(d, shot.id, { link: { url: taken.url!, source: "musinsa" } })).rejects.toBeInstanceOf(
      DuplicateUrlError,
    );
    await expect(
      repo.products.update(d, shot.id, { link: { url: trashed.url!, source: "musinsa" } }),
    ).rejects.toBeInstanceOf(DuplicateUrlError);
    expect((await repo.products.get(d, shot.id))?.url).toBeNull();
  });

  it("CARD-7 다른 기기의 상품이 쓰는 링크는 넣을 수 있고, 다른 기기의 상품은 바꿀 수 없다(null)", async () => {
    const repo = make();
    const a = await device(repo);
    const b = await device(repo);
    const theirs = await repo.products.insert(b, newProduct());
    const mine = await repo.products.insert(a, screenshotProduct());
    const p = await repo.products.update(a, mine.id, { link: { url: theirs.url!, source: "musinsa" } });
    expect(p?.url).toBe(theirs.url);
    expect(await repo.products.update(b, mine.id, { link: { url: "https://x.example/1", source: "other" } })).toBeNull();
  });
});
