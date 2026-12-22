import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import { createMockExtractor } from "@/server/extractor/mockExtractor";
import type { Extractor } from "@/server/extractor/types";
import {
  createProductService,
  LINK_IN_TRASH_MESSAGE,
  LINK_TAKEN_MESSAGE,
  NotFoundError,
  UserInputError,
  type ProductService,
} from "@/server/products/service";
import { createMemoryRepo } from "@/server/repo/memory";
import type { Repo } from "@/server/repo/types";
import { newProduct, screenshotProduct } from "../helpers/products";

/** CARD-7 (M12): ⋯ 메뉴 [링크 넣기]·[링크 바꾸기]. 분석하지 않고 링크와 출처만 바꾼다. */

const now = new Date("2026-12-22T03:00:00.000Z");
let repo: Repo;
let device: string;
let service: ProductService;
let analyzed: number;

beforeEach(async () => {
  repo = createMemoryRepo();
  device = randomUUID();
  await repo.devices.ensure(device);
  analyzed = 0;
  service = createProductService({
    repo,
    makeExtractor: () => {
      analyzed += 1;
      return createMockExtractor(() => now) as Extractor;
    },
    limits: { perDevice: 40, global: 400 },
    now: () => now,
  });
});

describe("CARD-7 링크 넣기·바꾸기", () => {
  it("CARD-7 스크린샷 상품에 링크를 넣으면 링크 상품이 되고(출처는 주소로), 이름·가격·사진은 그대로다. 분석하지 않는다", async () => {
    const shot = await repo.products.insert(device, screenshotProduct({ name: "캡처한 니트", price: 39000 }));
    const p = await service.setLink(device, shot.id, "  https://www.musinsa.com/products/777  ");
    expect(p).toMatchObject({ url: "https://www.musinsa.com/products/777", source: "musinsa", name: "캡처한 니트", price: 39000 });
    expect(analyzed).toBe(0);
  });

  it("CARD-7 링크를 넣은 뒤에는 할인 다시 확인(CARD-4)이 링크로 동작한다", async () => {
    const shot = await repo.products.insert(device, screenshotProduct());
    await service.setLink(device, shot.id, "https://www.musinsa.com/products/888");
    const p = await service.refreshDiscount(device, shot.id);
    expect(p.discount.fetchedAt).toBe(now.toISOString());
  });

  it("CARD-7 링크 상품의 링크를 바꾸면 출처도 새 주소를 따른다. 모르는 쇼핑몰은 other", async () => {
    const linked = await repo.products.insert(device, newProduct());
    expect((await service.setLink(device, linked.id, "https://www.29cm.co.kr/products/1")).source).toBe("29cm");
    expect((await service.setLink(device, linked.id, "https://shop.example.com/item/9")).source).toBe("other");
  });

  it("CARD-7 지금과 같은 링크면 그대로 돌려준다", async () => {
    const linked = await repo.products.insert(device, newProduct());
    const p = await service.setLink(device, linked.id, linked.url!);
    expect(p.url).toBe(linked.url);
  });

  it("CARD-7 저장함의 다른 상품이 쓰는 링크면 안내 문장으로 막는다", async () => {
    const taken = await repo.products.insert(device, newProduct());
    const shot = await repo.products.insert(device, screenshotProduct());
    const err = await service.setLink(device, shot.id, taken.url!).catch((e) => e);
    expect(err).toBeInstanceOf(UserInputError);
    expect(err.message).toBe(LINK_TAKEN_MESSAGE);
    expect((await repo.products.get(device, shot.id))?.url).toBeNull();
  });

  it("CARD-7 휴지통 상품이 쓰는 링크면 휴지통 안내 문장으로 막는다", async () => {
    const trashed = await repo.products.insert(device, newProduct());
    await repo.products.softDelete(device, trashed.id);
    const shot = await repo.products.insert(device, screenshotProduct());
    const err = await service.setLink(device, shot.id, trashed.url!).catch((e) => e);
    expect(err).toBeInstanceOf(UserInputError);
    expect(err.message).toBe(LINK_IN_TRASH_MESSAGE);
  });

  it("CARD-7 주소가 아니거나 http(s)가 아니면 UserInputError", async () => {
    const shot = await repo.products.insert(device, screenshotProduct());
    await expect(service.setLink(device, shot.id, "니트 사이트")).rejects.toBeInstanceOf(UserInputError);
    await expect(service.setLink(device, shot.id, "ftp://files.example.com/a")).rejects.toBeInstanceOf(UserInputError);
    await expect(service.setLink(device, shot.id, "javascript:alert(1)")).rejects.toBeInstanceOf(UserInputError);
  });

  it("CARD-7 다른 기기·휴지통·없는 상품은 NotFoundError", async () => {
    const shot = await repo.products.insert(device, screenshotProduct());
    await expect(service.setLink(randomUUID(), shot.id, "https://www.musinsa.com/products/1")).rejects.toBeInstanceOf(
      NotFoundError,
    );
    await expect(service.setLink(device, randomUUID(), "https://www.musinsa.com/products/1")).rejects.toBeInstanceOf(
      NotFoundError,
    );
    await repo.products.softDelete(device, shot.id);
    await expect(service.setLink(device, shot.id, "https://www.musinsa.com/products/1")).rejects.toBeInstanceOf(
      NotFoundError,
    );
  });
});
