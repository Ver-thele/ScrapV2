import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { createMemoryAuth } from "@/server/auth/memory";
import { createAccountService } from "@/server/auth/service";
import { createMemoryRepo } from "@/server/repo/memory";
import type { Repo } from "@/server/repo/types";

/** SPEC §8.12 LOG-3·LOG-7: 가입 지표. */

const PW = "correct-horse-9";

function setup(over?: (repo: Repo) => Repo) {
  const base = createMemoryRepo();
  const repo = over ? over(base) : base;
  const service = createAccountService({ repo, auth: createMemoryAuth() });
  return { base, service };
}

describe("§8.12 사용 지표 — 가입", () => {
  it("LOG-3 가입하면 계정 저장함 기기에 signed_up을 남긴다", async () => {
    const { base, service } = setup();
    const d = randomUUID();
    await base.devices.ensure(d);
    const { deviceId } = await service.signUp(d, { email: "me@example.com", password: PW });
    expect((await base.events.list(deviceId)).map((e) => e.name)).toEqual(["signed_up"]);
  });

  it("LOG-3 로그인은 signed_up이 아니다", async () => {
    const { base, service } = setup();
    const { deviceId } = await service.signUp(null, { email: "me@example.com", password: PW });
    await service.logIn(null, { email: "me@example.com", password: PW });
    expect(await base.events.list(deviceId)).toHaveLength(1);
  });

  it("LOG-7 기록에 실패해도 가입은 성공한다", async () => {
    const { service } = setup((r) => ({
      ...r,
      events: {
        ...r.events,
        async record() {
          throw new Error("db down");
        },
      },
    }));
    await expect(service.signUp(null, { email: "me@example.com", password: PW })).resolves.toMatchObject({ merged: 0 });
  });
});
