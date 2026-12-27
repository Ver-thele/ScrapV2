import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import type { SaveChannel } from "@/domain/event";
import { createMockExtractor } from "@/server/extractor/mockExtractor";
import { createProductService } from "@/server/products/service";
import { createMemoryRepo } from "@/server/repo/memory";
import type { Repo } from "@/server/repo/types";

/** SPEC §8.12 LOG-2·LOG-4·LOG-7: 담기 서비스가 남기는 사용 지표. */

const T0 = new Date("2026-12-26T03:00:00.000Z");
let repo: Repo;
let device: string;
/** LOG-7 서버 이벤트는 응답 뒤(defer)에 기록한다. 테스트는 미룬 일을 모아 두었다가 기다린다. */
let pending: Promise<void>[];
const flush = async () => {
  await Promise.all(pending);
  pending = [];
};

function make(channel?: SaveChannel, r: Repo = repo) {
  return createProductService({
    repo: r,
    makeExtractor: (_d, saveImage) => createMockExtractor(() => T0, saveImage),
    limits: { perDevice: 40, global: 400 },
    now: () => T0,
    deferEvents: (task) => void pending.push(task()),
    channel,
  });
}

const names = async (d = device) => {
  await flush();
  return (await repo.events.list(d)).map((e) => e.name);
};
const saves = async (d = device) => {
  await flush();
  return (await repo.events.list(d)).filter((e) => e.name === "product_saved");
};
const link = () => `https://www.musinsa.com/products/${randomUUID()}`;

beforeEach(async () => {
  repo = createMemoryRepo();
  device = randomUUID();
  await repo.devices.ensure(device);
  pending = [];
});

describe("§8.12 사용 지표 — 담기", () => {
  it("LOG-4 링크를 새로 담으면 product_saved {channel, kind: link, restored: false}", async () => {
    await make("share").addFromLink(device, link());
    const [e] = await saves();
    expect(e).toMatchObject({ props: { channel: "share", kind: "link", restored: false }, occurredAt: T0.toISOString() });
  });

  it("LOG-4 channel을 주지 않으면 web", async () => {
    await make().addFromLink(device, link());
    expect((await saves())[0]!.props.channel).toBe("web");
  });

  it("LOG-4 스크린샷으로 담으면 kind: screenshot", async () => {
    await make("ios").addFromScreenshot(device, { filename: "a.png", mimeType: "image/png", data: new Uint8Array([1, 2, 3]) });
    expect((await saves())[0]!.props).toMatchObject({ channel: "ios", kind: "screenshot", restored: false });
  });

  it("LOG-4 저장한 상품 번호를 남기고, 되살려도 같은 번호다", async () => {
    const url = link();
    const s = make();
    const { product } = await s.addFromLink(device, url);
    await s.moveToTrash(device, product.id);
    await s.addFromLink(device, url);
    expect((await saves()).map((e) => e.props.productId)).toEqual([product.id, product.id]);
  });

  it("LOG-4 이미 있는 상품(duplicate)은 세지 않는다", async () => {
    const url = link();
    const s = make();
    await s.addFromLink(device, url);
    await s.addFromLink(device, url);
    expect(await saves()).toHaveLength(1);
  });

  it("LOG-4 휴지통에 있던 링크를 다시 담으면 restored: true로 센다", async () => {
    const url = link();
    const s = make();
    const { product } = await s.addFromLink(device, url);
    await s.moveToTrash(device, product.id);
    await s.addFromLink(device, url);
    expect((await saves()).map((e) => e.props.restored)).toEqual([false, true]);
  });

  it("LOG-4 휴지통 비우기로 영구 삭제해도 누적 저장 수는 줄지 않는다", async () => {
    const s = make();
    const { product } = await s.addFromLink(device, link());
    await s.addFromLink(device, link());
    await s.moveToTrash(device, product.id);
    await s.emptyTrash(device);
    expect(await saves()).toHaveLength(2);
  });

  it("LOG-2 계정 없는 기기의 첫 저장에 guest_started를 한 번만 남긴다", async () => {
    const s = make();
    expect(await names()).toEqual([]);
    await s.addFromLink(device, link());
    await s.addFromLink(device, link());
    expect((await names()).filter((n) => n === "guest_started")).toHaveLength(1);
  });

  it("LOG-2 계정 저장함 기기의 저장은 guest_started가 아니다", async () => {
    await repo.accounts.bind(device, randomUUID());
    await make().addFromLink(device, link());
    expect(await names()).toEqual(["product_saved"]);
  });

  it("LOG-7 이벤트 기록에 실패해도 담기는 성공한다", async () => {
    const broken: Repo = {
      ...repo,
      events: {
        ...repo.events,
        async record() {
          throw new Error("db down");
        },
      },
    };
    const { product } = await make("web", broken).addFromLink(device, link());
    expect(product.status).toBe("saved");
  });
});
