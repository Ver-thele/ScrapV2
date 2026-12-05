import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { ProductSchema } from "@/domain/product";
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

const WEBP = new Uint8Array([0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4]);
const tick = () => new Promise((r) => setTimeout(r, 5));

describe.each(impls)("repo 계약: products (%s)", (_name, make) => {
  it("§5 넣은 상품을 그대로 읽는다(중첩 필드 보존, 도메인 스키마 통과)", async () => {
    const repo = make();
    const d = await device(repo);
    const input = newProduct();
    const saved = await repo.products.insert(d, input);
    expect(ProductSchema.parse(saved)).toEqual(saved);
    expect(saved).toMatchObject({
      source: input.source,
      url: input.url,
      name: input.name,
      brand: input.brand,
      imageUrl: input.imageUrl,
      price: input.price,
      originalPrice: input.originalPrice,
      category: input.category,
      attributes: input.attributes,
      discount: input.discount,
      status: "saved",
      mustBuy: false,
      mustBuyNote: null,
      mustBuyAt: null,
      deletedAt: null,
    });
    expect(await repo.products.get(d, saved.id)).toEqual(saved);
  });

  it("§5 스크린샷 상품의 사진 주소는 /api/images/<uuid>.webp이고 기기 코드가 들어가지 않는다", async () => {
    const repo = make();
    const d = await device(repo);
    const path = await repo.images.save(d, WEBP);
    const saved = await repo.products.insert(d, screenshotProduct({ imagePath: path }));
    expect(saved.imageUrl).toMatch(/^\/api\/images\/[0-9a-f-]{36}\.webp$/);
    expect(JSON.stringify(saved)).not.toContain(d);
  });

  it("SAV-1 목록은 휴지통을 빼고 최신순", async () => {
    const repo = make();
    const d = await device(repo);
    const a = await repo.products.insert(d, newProduct({ name: "첫째" }));
    await tick();
    const b = await repo.products.insert(d, newProduct({ name: "둘째" }));
    await tick();
    const c = await repo.products.insert(d, newProduct({ name: "셋째" }));
    await repo.products.softDelete(d, b.id);
    const list = await repo.products.list(d);
    expect(list.map((p) => p.id)).toEqual([c.id, a.id]);
  });

  it("TR-5 findByUrl은 휴지통 상품도 찾는다", async () => {
    const repo = make();
    const d = await device(repo);
    const p = await repo.products.insert(d, newProduct());
    await repo.products.softDelete(d, p.id);
    const found = await repo.products.findByUrl(d, p.url!);
    expect(found?.id).toBe(p.id);
    expect(found?.deletedAt).not.toBeNull();
    expect(await repo.products.findByUrl(d, "https://www.musinsa.com/products/none")).toBeNull();
  });

  it("TR-5 같은 기기에 같은 링크를 두 번 넣으면 DuplicateUrlError", async () => {
    const repo = make();
    const d = await device(repo);
    const input = newProduct();
    await repo.products.insert(d, input);
    await expect(repo.products.insert(d, input)).rejects.toBeInstanceOf(DuplicateUrlError);
  });

  it("CARD-3 상태를 바꾸고 되돌린다", async () => {
    const repo = make();
    const d = await device(repo);
    const p = await repo.products.insert(d, newProduct());
    expect((await repo.products.update(d, p.id, { status: "purchased" }))?.status).toBe("purchased");
    expect((await repo.products.update(d, p.id, { status: "saved" }))?.status).toBe("saved");
  });

  it("CARD-5 할인 정보를 바꾼다", async () => {
    const repo = make();
    const d = await device(repo);
    const p = await repo.products.insert(d, newProduct());
    const discount = { isOnSale: true, salePrice: 60000, endsAt: null, fetchedAt: "2026-12-05T00:00:00.000Z" };
    const u = await repo.products.update(d, p.id, { discount });
    expect(u?.discount).toEqual(discount);
  });

  it("§9 softDelete는 deleted_at을 채우고, restore는 비운다", async () => {
    const repo = make();
    const d = await device(repo);
    const p = await repo.products.insert(d, newProduct());
    const now = new Date("2026-12-04T05:00:00.000Z");
    const del = await repo.products.softDelete(d, p.id, now);
    expect(del?.deletedAt).toBe(now.toISOString());
    expect(await repo.products.softDelete(d, p.id)).toBeNull(); // 이미 휴지통
    const back = await repo.products.restore(d, p.id);
    expect(back?.deletedAt).toBeNull();
  });

  it("MB-1 무조건 살 것 필드를 켜고 끈다(켠 시각)", async () => {
    const repo = make();
    const d = await device(repo);
    const p = await repo.products.insert(d, newProduct());
    const at = "2026-12-04T03:00:00.000Z";
    const on = await repo.products.update(d, p.id, { mustBuy: true, mustBuyAt: at });
    expect(on).toMatchObject({ mustBuy: true, mustBuyAt: at });
    expect(ProductSchema.parse(on)).toEqual(on);
    const off = await repo.products.update(d, p.id, { mustBuy: false, mustBuyAt: null });
    expect(off).toMatchObject({ mustBuy: false, mustBuyNote: null, mustBuyAt: null });
    expect(await repo.products.get(d, p.id)).toEqual(off);
  });

  it("TR-3 listTrash는 휴지통 상품만 최근 삭제 순으로, countTrash는 그 개수", async () => {
    const repo = make();
    const d = await device(repo);
    const a = await repo.products.insert(d, newProduct({ name: "a" }));
    const b = await repo.products.insert(d, newProduct({ name: "b" }));
    const c = await repo.products.insert(d, newProduct({ name: "c" }));
    await repo.products.softDelete(d, a.id, new Date("2026-12-01T00:00:00.000Z"));
    await repo.products.softDelete(d, c.id, new Date("2026-12-03T00:00:00.000Z"));
    expect((await repo.products.listTrash(d)).map((p) => p.id)).toEqual([c.id, a.id]);
    expect(await repo.products.countTrash(d)).toBe(2);
    expect((await repo.products.list(d)).map((p) => p.id)).toEqual([b.id]);
  });

  it("TR-4 purgeTrash(기준 시각)는 그 시각 이전(포함)에 삭제된 것만 지우고 썸네일 경로를 돌려준다", async () => {
    const repo = make();
    const d = await device(repo);
    const path = await repo.images.save(d, WEBP);
    const old = await repo.products.insert(d, screenshotProduct({ imagePath: path }));
    const edge = await repo.products.insert(d, newProduct());
    const fresh = await repo.products.insert(d, newProduct());
    const live = await repo.products.insert(d, newProduct());
    const cutoff = new Date("2026-11-04T03:00:00.000Z");
    await repo.products.softDelete(d, old.id, new Date(cutoff.getTime() - 1));
    await repo.products.softDelete(d, edge.id, cutoff);
    await repo.products.softDelete(d, fresh.id, new Date(cutoff.getTime() + 1));

    const r = await repo.products.purgeTrash(d, cutoff.toISOString());
    expect(r.count).toBe(2);
    expect(r.imagePaths).toEqual([path]);
    expect(await repo.products.get(d, old.id)).toBeNull();
    expect(await repo.products.get(d, edge.id)).toBeNull();
    expect((await repo.products.get(d, fresh.id))?.deletedAt).not.toBeNull();
    expect((await repo.products.get(d, live.id))?.deletedAt).toBeNull();
  });

  it("TR-4 countTrash(기준 시각)는 그 시각 이전(포함)에 삭제된 것을 세지 않는다", async () => {
    const repo = make();
    const d = await device(repo);
    const old = await repo.products.insert(d, newProduct());
    const edge = await repo.products.insert(d, newProduct());
    const fresh = await repo.products.insert(d, newProduct());
    await repo.products.insert(d, newProduct()); // 저장함 상품은 세지 않는다
    const cutoff = new Date("2026-11-04T03:00:00.000Z");
    await repo.products.softDelete(d, old.id, new Date(cutoff.getTime() - 1));
    await repo.products.softDelete(d, edge.id, cutoff);
    await repo.products.softDelete(d, fresh.id, new Date(cutoff.getTime() + 1));
    expect(await repo.products.countTrash(d)).toBe(3);
    expect(await repo.products.countTrash(d, cutoff.toISOString())).toBe(1);
  });

  it("TR-3 purgeTrash(기준 없음)은 휴지통을 전부 비우되 저장함 상품은 건드리지 않는다", async () => {
    const repo = make();
    const d = await device(repo);
    const a = await repo.products.insert(d, newProduct());
    const b = await repo.products.insert(d, newProduct());
    const live = await repo.products.insert(d, newProduct());
    await repo.products.softDelete(d, a.id);
    await repo.products.softDelete(d, b.id);
    expect((await repo.products.purgeTrash(d)).count).toBe(2);
    expect(await repo.products.countTrash(d)).toBe(0);
    expect(await repo.products.get(d, live.id)).not.toBeNull();
    expect((await repo.products.purgeTrash(d)).count).toBe(0);
  });

  it("TR-3 purge는 휴지통에 있는 상품 한 개만 지우고 썸네일 경로를 돌려준다(저장함 상품은 null)", async () => {
    const repo = make();
    const d = await device(repo);
    const path = await repo.images.save(d, WEBP);
    const shot = await repo.products.insert(d, screenshotProduct({ imagePath: path }));
    const live = await repo.products.insert(d, newProduct());
    expect(await repo.products.purge(d, live.id)).toBeNull();
    expect(await repo.products.get(d, live.id)).not.toBeNull();
    await repo.products.softDelete(d, shot.id);
    expect(await repo.products.purge(d, shot.id)).toEqual({ imagePath: path });
    expect(await repo.products.get(d, shot.id)).toBeNull();
    expect(await repo.products.purge(d, shot.id)).toBeNull();
    expect(await repo.products.purge(d, "not-a-uuid")).toBeNull();
  });

  it("TR-5 영구 삭제하면 같은 링크를 새 상품으로 다시 담을 수 있다", async () => {
    const repo = make();
    const d = await device(repo);
    const input = newProduct();
    const p = await repo.products.insert(d, input);
    await repo.products.softDelete(d, p.id);
    await repo.products.purge(d, p.id);
    await expect(repo.products.insert(d, input)).resolves.toMatchObject({ url: input.url });
  });

  it("§9 없는 id·이상한 id는 null", async () => {
    const repo = make();
    const d = await device(repo);
    const id = randomUUID();
    expect(await repo.products.get(d, id)).toBeNull();
    expect(await repo.products.update(d, id, { status: "dropped" })).toBeNull();
    expect(await repo.products.softDelete(d, id)).toBeNull();
    expect(await repo.products.get(d, "not-a-uuid")).toBeNull();
  });
});

describe.each(impls)("repo 계약: images (%s)", (_name, make) => {
  it("§5 저장 → 읽기 → 지우기, 경로는 <device_id>/<uuid>.webp", async () => {
    const repo = make();
    const d = await device(repo);
    const path = await repo.images.save(d, WEBP);
    expect(path).toMatch(new RegExp(`^${d}/[0-9a-f-]{36}\\.webp$`));
    const name = path.split("/")[1]!;
    expect(Array.from((await repo.images.read(d, name)) ?? [])).toEqual(Array.from(WEBP));
    await repo.images.remove(d, path);
    expect(await repo.images.read(d, name)).toBeNull();
  });

  it("§5 이상한 이름은 읽지 않는다", async () => {
    const repo = make();
    const d = await device(repo);
    expect(await repo.images.read(d, "../x.webp")).toBeNull();
    expect(await repo.images.read(d, "a.png")).toBeNull();
  });
});

describe.each(impls)("repo 계약: analysis_log (%s)", (_name, make) => {
  it("§6 since 이후 기록만 센다(기기별·전체)", async () => {
    const repo = make();
    const d = await device(repo);
    const other = await device(repo);
    const t0 = new Date("2026-12-03T14:59:59.000Z");
    const t1 = new Date("2026-12-03T15:00:00.000Z"); // KST 12월 4일 0시
    await repo.analysis.record(d, true, t0);
    await repo.analysis.record(d, false, t1);
    await repo.analysis.record(d, true, t1);
    await repo.analysis.record(other, true, t1);
    expect(await repo.analysis.countSince(d, t1.toISOString())).toBe(2);
    expect(await repo.analysis.countSince(other, t1.toISOString())).toBe(1);
    // 전체 집계는 다른 테스트의 기록이 섞일 수 있어 최소값만 본다
    expect(await repo.analysis.countGlobalSince(d, t1.toISOString())).toBeGreaterThanOrEqual(3);
  });
});
