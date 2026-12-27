import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { endOfDayKst } from "@/lib/kst";
import { createMemoryAuth } from "@/server/auth/memory";
import { createAccountService } from "@/server/auth/service";
import { createMemoryMailer, MailError } from "@/server/email/mailer";
import { createEmailAlertService } from "@/server/email/service";
import { createMemoryRepo } from "@/server/repo/memory";
import { newProduct } from "../helpers/products";

const SITE = "https://site.example";
const SAVED_AT = new Date("2026-12-27T03:00:00.000Z");
let clock: Date;

function setup() {
  const repo = createMemoryRepo();
  const auth = createMemoryAuth();
  const accounts = createAccountService({ repo, auth });
  const service = createEmailAlertService({ repo, auth, now: () => clock });
  const mailer = createMemoryMailer();
  async function user(on = true) {
    const device = randomUUID();
    await repo.devices.ensure(device);
    const email = `${randomUUID()}@example.com`;
    const { deviceId } = await accounts.signUp(device, { email, password: "correct-horse-9" });
    if (on) await service.setAlerts(deviceId, { enabled: true });
    return { deviceId, email };
  }
  const add = (deviceId: string, over: Parameters<typeof newProduct>[0] = {}) => repo.products.insert(deviceId, newProduct(over), SAVED_AT);
  const names = async (d: string) => (await repo.events.list(d)).map((e) => e.name).filter((n) => n.startsWith("email_"));
  return { repo, service, mailer, user, add, names, run: () => service.run(mailer, SITE) };
}
const hash = (url: string, key: string) => new URLSearchParams(new URL(url).hash.slice(1)).get(key)!;
const linkIn = (text: string, label: string) => new RegExp(`${label}: (\\S+)`).exec(text)![1]!;

beforeEach(() => {
  clock = new Date("2026-12-30T00:10:00.000Z"); // 30일 09:10 KST
});

describe("§8.13 MAIL-1 켜고 끄기", () => {
  it("MAIL-1 기본은 꺼짐이고, 켠 사람에게만 보낸다", async () => {
    const t = setup();
    const off = await t.user(false);
    const on = await t.user();
    await t.add(off.deviceId);
    await t.add(on.deviceId);
    expect(await t.service.status(off.deviceId)).toEqual({ enabled: false });
    expect(await t.run()).toEqual({ recipients: 1, sent: 1, failed: 0, stoppedEarly: false });
    expect(t.mailer.outbox.map((m) => m.to)).toEqual([on.email]);
  });

  it("MAIL-1 게스트는 켤 수 없다", async () => {
    const t = setup();
    const guest = randomUUID();
    await t.repo.devices.ensure(guest);
    expect(await t.service.status(guest)).toBeNull();
    await expect(t.service.setAlerts(guest, { enabled: true })).rejects.toThrow("로그인하면");
  });

  it("LOG-12 설정에서 끄면 email_unsubscribed {from: settings} 한 줄(이미 꺼져 있으면 남기지 않는다)", async () => {
    const t = setup();
    const { deviceId } = await t.user();
    await t.service.setAlerts(deviceId, { enabled: false });
    await t.service.setAlerts(deviceId, { enabled: false });
    expect((await t.repo.events.list(deviceId)).filter((e) => e.name === "email_unsubscribed").map((e) => e.props)).toEqual([{ from: "settings" }]);
  });
});

describe("§8.13 MAIL-4·5·6 하루 한 번 발송", () => {
  it("MAIL-4 상품마다 메일을 따로 보내고, LOG-10 email_sent에 상품 번호와 종류가 남는다", async () => {
    const t = setup();
    const { deviceId } = await t.user();
    const knit = await t.add(deviceId, { name: "니트" });
    const base = newProduct();
    const coat = await t.add(deviceId, { name: "코트", discount: { ...base.discount, endsAt: endOfDayKst("2026-12-31") } });
    await t.run();
    expect(t.mailer.outbox.map((m) => m.subject)).toEqual(["내일 할인이 끝나요: 코트", "3일 전에 담은 니트, 이 상품은 어때요?"]);
    expect((await t.repo.events.list(deviceId)).filter((e) => e.name === "email_sent").map((e) => e.props)).toEqual([
      { productId: coat.id, kind: "sale_ending" },
      { productId: knit.id, kind: "saved_reminder" },
    ]);
  });

  it("MAIL-5 같은 날 두 번, 동시에 돌아도 한 번만 보낸다", async () => {
    const t = setup();
    const { deviceId } = await t.user();
    await t.add(deviceId);
    await Promise.all([t.run(), t.run()]);
    await t.run();
    expect(t.mailer.outbox).toHaveLength(1);
  });

  it("MAIL-4 한도를 넘은 저장 알림은 다음 날 보낸다", async () => {
    const t = setup();
    const { deviceId } = await t.user();
    for (let i = 0; i < 5; i++) await t.add(deviceId);
    expect((await t.run()).sent).toBe(3);
    expect((await t.run()).sent).toBe(0); // 같은 날 또 돌아도 3통을 넘지 않는다
    clock = new Date("2026-12-31T00:10:00.000Z");
    expect((await t.run()).sent).toBe(2);
    clock = new Date("2027-01-01T00:10:00.000Z");
    expect((await t.run()).sent).toBe(0);
  });

  it("MAIL-5 확실히 안 나간 메일은 다음 실행에서 다시 보내고, 알 수 없으면 다시 보내지 않는다", async () => {
    for (const [notSent, expected] of [[true, 1], [false, 0]] as const) {
      const t = setup();
      const { deviceId } = await t.user();
      await t.add(deviceId);
      const broken = { ...t.mailer, send: async () => { throw new MailError("E", notSent, false); } };
      vi.spyOn(console, "error").mockImplementation(() => {});
      expect(await t.service.run(broken, SITE)).toMatchObject({ sent: 0, failed: 1 });
      expect(await t.names(deviceId)).toEqual([]);
      expect((await t.run()).sent).toBe(expected);
    }
  });

  it("MAIL-6 메일 로그인에 실패하면 바로 멈춘다", async () => {
    const t = setup();
    for (let i = 0; i < 3; i++) await t.add((await t.user()).deviceId);
    const send = vi.fn(async () => { throw new MailError("EAUTH", true, true); });
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await t.service.run({ ...t.mailer, send }, SITE)).toMatchObject({ failed: 1, stoppedEarly: true });
    expect(send).toHaveBeenCalledTimes(1);
    expect((await t.run()).sent).toBe(3);
  });

  it("MAIL-6 한 사람 것이 실패해도 나머지는 보낸다", async () => {
    const t = setup();
    const a = await t.user();
    const b = await t.user();
    await t.add(a.deviceId);
    await t.add(b.deviceId);
    const list = t.repo.products.list;
    vi.spyOn(t.repo.products, "list").mockImplementation((d) => (d === a.deviceId ? Promise.reject(new Error("x")) : list(d)));
    vi.spyOn(console, "error").mockImplementation(() => {});
    await t.run();
    expect(t.mailer.outbox.map((m) => m.to)).toEqual([b.email]);
  });
});

describe("§8.13 MAIL-7 메일에서 들어오기", () => {
  it("MAIL-7 본인 저장함이면 상품 카드로, 다른 브라우저면 로그인 안내. LOG-11 email_clicked는 둘 다 남는다", async () => {
    const t = setup();
    const { deviceId } = await t.user();
    const p = await t.add(deviceId);
    await t.run();
    const id = hash(linkIn(t.mailer.outbox[0]!.text, "살지 정하기"), "s");
    expect(await t.service.click(deviceId, { id })).toEqual({ href: `/saved/all#p-${p.id}` });
    expect(await t.service.click(randomUUID(), { id })).toEqual({ href: null });
    expect(await t.service.click(null, { id })).toEqual({ href: null });
    expect(await t.names(deviceId)).toEqual(["email_sent", "email_clicked", "email_clicked", "email_clicked"]);
  });

  it("MAIL-7 영구 삭제된 상품이면 저장함으로, 이상한 번호는 오류", async () => {
    const t = setup();
    expect(await t.service.click(null, { id: randomUUID() })).toEqual({ href: "/saved" });
    await expect(t.service.click(null, { id: "x" })).rejects.toThrow("링크가 올바르지 않아요");
  });
});

describe("§8.13 MAIL-8 메일에서 끄기", () => {
  it("MAIL-8 로그인 없이 끄고, 다음 실행부터 보내지 않는다. LOG-12 {from: mail}은 한 줄", async () => {
    const t = setup();
    const { deviceId } = await t.user();
    await t.add(deviceId);
    await t.run();
    const token = hash(linkIn(t.mailer.outbox[0]!.text, "이메일 알림 끄기"), "t");
    await t.service.off({ token });
    await t.service.off({ token });
    expect(await t.service.status(deviceId)).toEqual({ enabled: false });
    expect((await t.repo.events.list(deviceId)).filter((e) => e.name === "email_unsubscribed").map((e) => e.props)).toEqual([{ from: "mail" }]);
    await t.add(deviceId);
    expect(await t.run()).toMatchObject({ recipients: 0, sent: 0 });
  });

  it("MAIL-8 상품이 영구 삭제돼도 끄기 링크는 된다", async () => {
    const t = setup();
    const { deviceId } = await t.user();
    const p = await t.add(deviceId);
    await t.run();
    const token = hash(linkIn(t.mailer.outbox[0]!.text, "이메일 알림 끄기"), "t");
    await t.repo.products.softDelete(deviceId, p.id);
    await t.repo.products.purge(deviceId, p.id);
    await t.service.off({ token });
    expect(await t.service.status(deviceId)).toEqual({ enabled: false });
  });

  it("MAIL-8 모르는 토큰도 똑같이 성공(켜져 있는지 알려 주지 않는다)", async () => {
    await expect(setup().service.off({ token: randomUUID() })).resolves.toBeUndefined();
  });
});
