import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import { ProductSchema } from "@/domain/product";
import { TRASH_DAYS } from "@/lib/trash";
import { createMockExtractor } from "@/server/extractor/mockExtractor";
import type { Extractor } from "@/server/extractor/types";
import {
  createProductService,
  LimitExceededError,
  NotFoundError,
    type ProductService,
} from "@/server/products/service";
import { createMemoryRepo } from "@/server/repo/memory";
import type { Repo } from "@/server/repo/types";

/** S2: 무조건 살 것(MB-1)과 휴지통(TR-1~TR-6)의 서비스 계약. */

const T0 = new Date("2026-12-04T03:00:00.000Z"); // KST 12/4 12:00
const DAY = 24 * 60 * 60 * 1000;
const PNG = new Uint8Array([1, 2, 3]);

let repo: Repo;
let now: Date;
let device: string;
let linkCalls: string[];
let service: ProductService;
/** 응답 뒤로 미룬 작업(next/server의 after 대신). flush()로 실행한다. */
let deferred: (() => Promise<void>)[];
async function flush() {
  while (deferred.length) await deferred.shift()!();
}

/** mock 분석기를 감싸 링크 분석 호출을 세고, 스크린샷은 썸네일 경로가 반드시 생기게 한다. */
function extractor(saveImage: (webp: Uint8Array) => Promise<string>): Extractor {
  const inner = createMockExtractor(() => now, saveImage);
  return {
    async extractFromLink(url) {
      linkCalls.push(url);
      return inner.extractFromLink(url);
    },
    async extractFromPage(input) {
      linkCalls.push(input.url);
      return inner.extractFromPage(input);
    },
    async extractFromScreenshot(input) {
      const p = await inner.extractFromScreenshot(input);
      if (!p.imagePath) p.imagePath = await saveImage(new Uint8Array([9, 9]));
      return p;
    },
    fetchDiscount: (url) => inner.fetchDiscount(url),
  };
}

function make(limits = { perDevice: 40, global: 400 }) {
  return createProductService({
    repo,
    makeExtractor: (_d, save) => extractor(save),
    limits,
    now: () => now,
    defer: (task) => void deferred.push(task),
  });
}

const link = (n: string) => `https://www.musinsa.com/products/${n}`;
const add = (n: string, who = device) => service.addFromLink(who, link(n));
const shot = (who = device) => service.addFromScreenshot(who, { filename: "a.png", mimeType: "image/png", data: PNG });
const imageName = (url: string | null) => url!.split("/").pop()!;

async function otherDevice() {
  const id = randomUUID();
  await repo.devices.ensure(id);
  return id;
}

beforeEach(async () => {
  repo = createMemoryRepo();
  now = T0;
  device = randomUUID();
  await repo.devices.ensure(device);
  linkCalls = [];
  deferred = [];
  service = make();
});

describe("MB-1 무조건 살 것", () => {
  it("MB-1 켜면 별과 켠 시각(must_buy_at)이 남는다", async () => {
    const { product } = await add("mb1");
    const on = await service.setMustBuy(device, product.id, true);
    expect(on).toMatchObject({ mustBuy: true, mustBuyAt: now.toISOString() });
    expect(ProductSchema.parse(on)).toEqual(on);
    expect(await repo.products.get(device, product.id)).toEqual(on);
  });

  it("MB-1 끄면 켠 시각을 지운다", async () => {
    const { product } = await add("mb1c");
    await service.setMustBuy(device, product.id, true);
    expect(await service.setMustBuy(device, product.id, false)).toMatchObject({ mustBuy: false, mustBuyAt: null });
  });

  it("MB-1 메모 기능은 없다: 켜고 꺼도 must_buy_note는 항상 null(예전에 남은 메모도 지운다)", async () => {
    const { product } = await add("mb1n");
    await repo.products.update(device, product.id, { mustBuy: true, mustBuyNote: "예전 메모", mustBuyAt: now.toISOString() });
    expect((await service.setMustBuy(device, product.id, true)).mustBuyNote).toBeNull();
    expect((await service.setMustBuy(device, product.id, false)).mustBuyNote).toBeNull();
  });

  it("MB-1 이미 켜진 상품을 또 켜도 켠 시각은 처음 그대로", async () => {
    const { product } = await add("mb1e");
    await service.setMustBuy(device, product.id, true);
    const first = now.toISOString();
    now = new Date(now.getTime() + DAY);
    expect((await service.setMustBuy(device, product.id, true)).mustBuyAt).toBe(first);
  });

  it("MB-1 껐다 다시 켜면 켠 시각이 새로 찍힌다", async () => {
    const { product } = await add("mb1f");
    await service.setMustBuy(device, product.id, true);
    await service.setMustBuy(device, product.id, false);
    now = new Date(now.getTime() + DAY);
    expect((await service.setMustBuy(device, product.id, true)).mustBuyAt).toBe(now.toISOString());
  });

  it("MB-1 이미 꺼진 상품을 또 꺼도 괜찮다", async () => {
    const { product } = await add("mb1h");
    expect(await service.setMustBuy(device, product.id, false)).toMatchObject({ mustBuy: false, mustBuyAt: null });
  });

  it("MB-1 샀어요·포기한 상품도 별은 바꿀 수 있고 상태는 그대로다", async () => {
    const { product } = await add("mb1i");
    await service.setStatus(device, product.id, "purchased");
    expect(await service.setMustBuy(device, product.id, true)).toMatchObject({ mustBuy: true, status: "purchased" });
  });

  it("MB-1 다른 기기·휴지통·없는 상품은 NotFoundError", async () => {
    const { product } = await add("mb1g");
    const other = await otherDevice();
    await expect(service.setMustBuy(other, product.id, true)).rejects.toBeInstanceOf(NotFoundError);
    await expect(service.setMustBuy(device, randomUUID(), true)).rejects.toBeInstanceOf(NotFoundError);
    await service.moveToTrash(device, product.id);
    await expect(service.setMustBuy(device, product.id, true)).rejects.toBeInstanceOf(NotFoundError);
    expect((await repo.products.get(device, product.id))?.mustBuy).toBe(false);
  });
});

describe("TR-1·TR-2·TR-6 삭제와 휴지통", () => {
  it("TR-1 삭제는 deleted_at = 지금으로 휴지통에 옮기고, 되돌리기(복원)하면 값이 그대로 돌아온다", async () => {
    const { product } = await add("tr1");
    await service.setMustBuy(device, product.id, true);
    const trashed = await service.moveToTrash(device, product.id);
    expect(trashed.deletedAt).toBe(now.toISOString());
    expect(await service.trashCount(device)).toBe(1);
    const back = await service.restoreFromTrash(device, product.id);
    expect(back).toMatchObject({ deletedAt: null, mustBuy: true, status: "saved" });
    expect(await service.list(device)).toHaveLength(1);
    expect(await service.trashCount(device)).toBe(0);
  });

  it("TR-2 휴지통 상품은 저장함 목록에서 빠지고 휴지통 목록에만 있다", async () => {
    const a = await add("tr2a");
    await add("tr2b");
    await service.moveToTrash(device, a.product.id);
    expect((await service.list(device)).map((p) => p.id)).not.toContain(a.product.id);
    expect((await service.listTrash(device)).map((p) => p.id)).toEqual([a.product.id]);
  });

  it("TR-2 휴지통 상품은 상태·종료일·할인 새로고침·무조건 살 것을 바꿀 수 없다", async () => {
    const { product } = await add("tr2c");
    await service.moveToTrash(device, product.id);
    await expect(service.setStatus(device, product.id, "purchased")).rejects.toBeInstanceOf(NotFoundError);
    await expect(service.setDiscountEnd(device, product.id, "2026-12-09")).rejects.toBeInstanceOf(NotFoundError);
    await expect(service.refreshDiscount(device, product.id)).rejects.toBeInstanceOf(NotFoundError);
    await expect(service.setMustBuy(device, product.id, true)).rejects.toBeInstanceOf(NotFoundError);
  });

  it("TR-3 휴지통 목록은 최근 삭제 순", async () => {
    const a = await add("tr3a");
    const b = await add("tr3b");
    const c = await add("tr3c");
    await service.moveToTrash(device, b.product.id);
    now = new Date(now.getTime() + 1000);
    await service.moveToTrash(device, c.product.id);
    now = new Date(now.getTime() + 1000);
    await service.moveToTrash(device, a.product.id);
    expect((await service.listTrash(device)).map((p) => p.id)).toEqual([a.product.id, c.product.id, b.product.id]);
  });

  it("TR-6 포기했어요는 휴지통이 아니다: 저장함에 남고 휴지통에는 없다", async () => {
    const { product } = await add("tr6");
    await service.setStatus(device, product.id, "dropped");
    expect((await service.list(device)).map((p) => [p.id, p.status])).toEqual([[product.id, "dropped"]]);
    expect(await service.listTrash(device)).toEqual([]);
    expect(await service.trashCount(device)).toBe(0);
  });

  it("TR-6 휴지통에 갔다 돌아와도 포기했어요 상태가 그대로다", async () => {
    const { product } = await add("tr6b");
    await service.setStatus(device, product.id, "dropped");
    await service.moveToTrash(device, product.id);
    expect((await service.restoreFromTrash(device, product.id)).status).toBe("dropped");
  });
});

describe("TR-3 복원·영구 삭제·비우기", () => {
  it("TR-3 복원은 휴지통에 있는 상품만: 저장함 상품·없는 상품·다른 기기는 NotFoundError", async () => {
    const { product } = await add("tr3r");
    await expect(service.restoreFromTrash(device, product.id)).rejects.toBeInstanceOf(NotFoundError);
    await expect(service.restoreFromTrash(device, randomUUID())).rejects.toBeInstanceOf(NotFoundError);
    await service.moveToTrash(device, product.id);
    const other = await otherDevice();
    await expect(service.restoreFromTrash(other, product.id)).rejects.toBeInstanceOf(NotFoundError);
    await expect(service.restoreFromTrash(device, product.id)).resolves.toMatchObject({ id: product.id, deletedAt: null });
  });

  it("TR-3 영구 삭제는 휴지통 상품만 지우고 Storage 썸네일도 지운다", async () => {
    const { product } = await shot();
    const name = imageName(product.imageUrl);
    expect(await repo.images.read(device, name)).not.toBeNull();
    await expect(service.deleteForever(device, product.id)).rejects.toBeInstanceOf(NotFoundError); // 아직 저장함
    expect(await repo.products.get(device, product.id)).not.toBeNull();
    await service.moveToTrash(device, product.id);
    await service.deleteForever(device, product.id);
    expect(await repo.products.get(device, product.id)).toBeNull();
    expect(await repo.images.read(device, name)).toBeNull();
    await expect(service.deleteForever(device, product.id)).rejects.toBeInstanceOf(NotFoundError);
  });

  it("TR-3 휴지통 비우기는 휴지통만 모두 지우고(썸네일 포함) 지운 개수를 돌려준다. 저장함은 그대로", async () => {
    const s = await shot();
    const l = await add("tr3e1");
    const keep = await add("tr3e2");
    await service.moveToTrash(device, s.product.id);
    await service.moveToTrash(device, l.product.id);
    expect(await service.emptyTrash(device)).toBe(2);
    expect(await service.trashCount(device)).toBe(0);
    expect(await repo.images.read(device, imageName(s.product.imageUrl))).toBeNull();
    expect((await service.list(device)).map((p) => p.id)).toEqual([keep.product.id]);
    expect(await service.emptyTrash(device)).toBe(0);
  });

  it("TR-3 다른 기기의 휴지통은 비우거나 영구 삭제할 수 없다", async () => {
    const { product } = await add("tr3o");
    await service.moveToTrash(device, product.id);
    const other = await otherDevice();
    expect(await service.emptyTrash(other)).toBe(0);
    await expect(service.deleteForever(other, product.id)).rejects.toBeInstanceOf(NotFoundError);
    expect(await service.trashCount(device)).toBe(1);
  });
});

describe("TR-4 30일이 지나면 영구 삭제(지연 정리)", () => {
  async function trashedScreenshot() {
    const { product } = await shot();
    await service.moveToTrash(device, product.id); // 삭제 시각 = T0
    return { id: product.id, name: imageName(product.imageUrl) };
  }

  it("TR-4 보관 기간은 30일(TRASH_DAYS)", () => {
    expect(TRASH_DAYS).toBe(30);
  });

  it("TR-4 30일이 되기 1밀리초 전까지는 남아 있고 썸네일도 있다", async () => {
    const { id, name } = await trashedScreenshot();
    now = new Date(T0.getTime() + TRASH_DAYS * DAY - 1);
    expect((await service.listTrash(device)).map((p) => p.id)).toEqual([id]);
    expect(await repo.images.read(device, name)).not.toBeNull();
  });

  it("TR-4 30일이 되는 순간 휴지통을 조회하면 영구 삭제되고 썸네일도 지워진다", async () => {
    const { id, name } = await trashedScreenshot();
    now = new Date(T0.getTime() + TRASH_DAYS * DAY);
    expect(await service.listTrash(device)).toEqual([]);
    await flush(); // 정리는 응답 뒤에 돈다
    expect(await repo.products.get(device, id)).toBeNull();
    expect(await repo.images.read(device, name)).toBeNull();
  });

  it("TR-4 저장함을 조회할 때도 지연 정리한다", async () => {
    const { id, name } = await trashedScreenshot();
    await add("tr4keep");
    now = new Date(T0.getTime() + TRASH_DAYS * DAY + 1);
    expect(await service.list(device)).toHaveLength(1);
    await flush();
    expect(await repo.products.get(device, id)).toBeNull();
    expect(await repo.images.read(device, name)).toBeNull();
    expect(await service.trashCount(device)).toBe(0);
  });

  it("TR-4·SAV-3 저장함 화면용 overview는 정리한 뒤의 목록과 휴지통 개수를 함께 준다", async () => {
    const old = await add("tr4o1");
    const recent = await add("tr4o2");
    await add("tr4o3");
    await service.moveToTrash(device, old.product.id); // T0
    now = new Date(T0.getTime() + 5 * DAY);
    await service.moveToTrash(device, recent.product.id);
    now = new Date(T0.getTime() + TRASH_DAYS * DAY);
    const o = await service.overview(device);
    expect(o.products).toHaveLength(1);
    expect(o.trashCount).toBe(1); // old는 정리됐고 recent만 남았다
  });

  it("TR-4 상품마다 삭제 시각 기준: 일찍 지운 것만 지우고 늦게 지운 것은 남긴다", async () => {
    const early = await add("tr4e");
    const late = await add("tr4l");
    await service.moveToTrash(device, early.product.id); // T0
    now = new Date(T0.getTime() + 10 * DAY);
    await service.moveToTrash(device, late.product.id);
    now = new Date(T0.getTime() + 30 * DAY); // early는 정확히 30일, late는 20일
    expect((await service.listTrash(device)).map((p) => p.id)).toEqual([late.product.id]);
  });

  it("TR-4 삭제한 시각 기준 30일이다: KST 날짜가 바뀌는 UTC 15:00과 상관없이 같은 시각에 지운다", async () => {
    const { product } = await add("tr4kst");
    now = new Date("2026-12-04T14:59:59.000Z"); // KST 23:59:59
    await service.moveToTrash(device, product.id);
    now = new Date("2027-01-03T14:59:58.000Z");
    expect(await service.trashCount(device)).toBe(1);
    now = new Date("2027-01-03T14:59:59.000Z");
    expect(await service.listTrash(device)).toEqual([]);
  });

  it("TR-4 30일이 지난 상품의 링크를 다시 담으면 복원이 아니라 새로 분석해 담는다", async () => {
    const url = link("tr4old");
    const first = await service.addFromLink(device, url);
    await service.moveToTrash(device, first.product.id);
    now = new Date(T0.getTime() + TRASH_DAYS * DAY);
    const again = await service.addFromLink(device, url);
    expect(again.notice).toBeUndefined();
    expect(again.product.id).not.toBe(first.product.id);
    expect(linkCalls).toEqual([url, url]);
  });

  it("TR-4 만료된 상품은 복원할 수 없다(NotFoundError)", async () => {
    const { product } = await add("tr4r");
    await service.moveToTrash(device, product.id);
    now = new Date(T0.getTime() + TRASH_DAYS * DAY);
    await expect(service.restoreFromTrash(device, product.id)).rejects.toBeInstanceOf(NotFoundError);
  });

  it("TR-4 다른 기기의 만료 상품은 이 기기 조회로 정리되지 않는다", async () => {
    const mine = await add("tr4m");
    await service.moveToTrash(device, mine.product.id);
    const other = await otherDevice();
    now = new Date(T0.getTime() + TRASH_DAYS * DAY);
    await service.list(other);
    await flush();
    expect(await repo.products.get(device, mine.product.id)).not.toBeNull();
  });
});

describe("TR-4 지연 정리는 응답을 막지 않는다", () => {
  async function expiredTrash() {
    const { product } = await shot();
    await service.moveToTrash(device, product.id); // 삭제 시각 = T0
    await add("keep");
    now = new Date(T0.getTime() + TRASH_DAYS * DAY);
    return { id: product.id, name: imageName(product.imageUrl) };
  }

  it("TR-4 overview는 지연 정리를 기다리지 않는다(정리는 응답 뒤로 미룬다)", async () => {
    await expiredTrash();
    repo.products.purgeTrash = () => new Promise(() => undefined); // 끝나지 않는 정리
    const o = await service.overview(device);
    expect(o.products).toHaveLength(1);
    expect(deferred).toHaveLength(1);
  });

  it("TR-4 list·listTrash·trashCount도 정리를 응답 뒤로 미룬다", async () => {
    await expiredTrash();
    repo.products.purgeTrash = () => new Promise(() => undefined);
    await service.list(device);
    await service.listTrash(device);
    await service.trashCount(device);
    expect(deferred).toHaveLength(3);
  });

  it("TR-4·SAV-3 정리 전이라도 30일 지난 상품은 휴지통 개수·목록에 넣지 않는다", async () => {
    const recent = await add("recent");
    const { id, name } = await expiredTrash(); // 삭제 T0, 지금 = T0 + 30일
    await service.moveToTrash(device, recent.product.id); // 방금 지운 것은 남는다
    expect((await service.overview(device)).trashCount).toBe(1);
    expect(await service.trashCount(device)).toBe(1);
    expect((await service.listTrash(device)).map((p) => p.id)).toEqual([recent.product.id]);
    expect(await repo.products.get(device, id)).not.toBeNull(); // 아직 정리 전
    await flush();
    expect(await repo.products.get(device, id)).toBeNull();
    expect(await repo.images.read(device, name)).toBeNull();
  });

  it("TR-4 지연 정리가 실패해도 overview는 정상으로 응답하고 다음 조회 때 다시 시도한다", async () => {
    const { id } = await expiredTrash();
    const real = repo.products.purgeTrash;
    repo.products.purgeTrash = () => Promise.reject(new Error("db down"));
    const o = await service.overview(device);
    expect(o).toMatchObject({ trashCount: 0 });
    expect(o.products).toHaveLength(1);
    await expect(flush()).resolves.toBeUndefined();
    expect(await repo.products.get(device, id)).not.toBeNull();
    repo.products.purgeTrash = real;
    await service.overview(device);
    await flush();
    expect(await repo.products.get(device, id)).toBeNull();
  });

  it("TR-4 복원은 정리를 기다린 뒤 진행한다(미루지 않는다)", async () => {
    const { id } = await expiredTrash();
    await expect(service.restoreFromTrash(device, id)).rejects.toBeInstanceOf(NotFoundError);
    expect(deferred).toHaveLength(0);
    expect(await repo.products.get(device, id)).toBeNull();
  });
});

describe("TR-5 복원·중복 안내", () => {
  it("TR-5 휴지통의 같은 링크는 분석 없이 복원하고 무조건 살 것·상태가 그대로다", async () => {
    const url = link("tr5keep");
    const first = await service.addFromLink(device, url);
    await service.setMustBuy(device, first.product.id, true);
    await service.setStatus(device, first.product.id, "purchased");
    await service.moveToTrash(device, first.product.id);
    const logged = await repo.analysis.countSince(device, "2000-01-01T00:00:00.000Z");
    const again = await service.addFromLink(device, url);
    expect(again.notice).toBe("restored");
    expect(again.product).toMatchObject({ id: first.product.id, mustBuy: true, status: "purchased", deletedAt: null });
    expect(linkCalls).toEqual([url]);
    expect(await repo.analysis.countSince(device, "2000-01-01T00:00:00.000Z")).toBe(logged);
  });

  it("TR-5 복원한 뒤 같은 링크를 또 담으면 duplicate", async () => {
    const url = link("tr5dup");
    const first = await service.addFromLink(device, url);
    await service.moveToTrash(device, first.product.id);
    expect((await service.addFromLink(device, url)).notice).toBe("restored");
    expect((await service.addFromLink(device, url)).notice).toBe("duplicate");
  });

  it("TR-5 분석 한도를 다 쓴 뒤에도 휴지통 상품은 복원된다(모델을 부르지 않으니까)", async () => {
    const limited = make({ perDevice: 1, global: 400 });
    const url = link("tr5limit");
    const first = await limited.addFromLink(device, url);
    await limited.moveToTrash(device, first.product.id);
    await expect(limited.addFromLink(device, link("tr5other"))).rejects.toBeInstanceOf(LimitExceededError);
    expect((await limited.addFromLink(device, url)).notice).toBe("restored");
  });

  it("TR-5 다른 기기가 지운 같은 링크는 이 기기에서 복원되지 않는다", async () => {
    const url = link("tr5iso");
    const other = await otherDevice();
    const theirs = await service.addFromLink(other, url);
    await service.moveToTrash(other, theirs.product.id);
    const mine = await service.addFromLink(device, url);
    expect(mine.notice).toBeUndefined();
    expect(mine.product.id).not.toBe(theirs.product.id);
    expect(await service.trashCount(other)).toBe(1);
  });
});
