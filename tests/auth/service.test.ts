import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { createMemoryAuth } from "@/server/auth/memory";
import { createAccountService } from "@/server/auth/service";
import { AuthInputError } from "@/server/auth/types";
import { createMemoryRepo } from "@/server/repo/memory";
import { newProduct } from "../helpers/products";

function setup() {
  const repo = createMemoryRepo();
  const auth = createMemoryAuth();
  const service = createAccountService({ repo, auth });
  const device = async () => {
    const id = randomUUID();
    await repo.devices.ensure(id);
    return id;
  };
  const lastMail = () => auth.outbox[auth.outbox.length - 1]!;
  const register = (email: string, password: string, deviceId: string | null) => service.signUp(deviceId, { email, password });
  return { repo, auth, service, device, lastMail, register };
}

const PW = "correct-horse-9";

describe("§4.1 이메일 계정", () => {
  it("ACC-1 가입하면 확인 메일 없이 바로 로그인되고, 이 브라우저의 저장함이 계정 저장함이 된다", async () => {
    const { service, auth, repo, device } = setup();
    const d = await device();
    await repo.products.insert(d, newProduct());
    const signedIn = await service.signUp(d, { email: " Me@Example.com ", password: PW });
    expect(signedIn).toEqual({ deviceId: d, merged: 0 });
    expect(auth.outbox).toEqual([]);
    expect(await service.status(d)).toEqual({ email: "me@example.com", signedIn: true, mergedAway: false });
  });

  it("ACC-1 이미 가입한 이메일이면 로그인하라는 문장", async () => {
    const { device, register } = setup();
    await register("me@example.com", PW, await device());
    await expect(register("me@example.com", PW, await device())).rejects.toThrow("이미 가입한 이메일이에요");
  });

  it("ACC-1 비밀번호는 8자 이상, 이메일 형식이 틀리면 400 문장", async () => {
    const { service } = setup();
    await expect(service.signUp(null, { email: "me@example.com", password: "short" })).rejects.toThrow("8자 이상");
    await expect(service.signUp(null, { email: "not-an-email", password: PW })).rejects.toBeInstanceOf(AuthInputError);
    await expect(service.signUp(null, null)).rejects.toBeInstanceOf(AuthInputError);
  });

  it("ACC-3 기기 없이 가입해도 빈 계정 저장함을 새로 만든다", async () => {
    const { service } = setup();
    const signedIn = await service.signUp(null, { email: "me@example.com", password: PW });
    expect((await service.status(signedIn.deviceId)).email).toBe("me@example.com");
  });

  it("ACC-3·ACC-4 다른 기기에서 로그인하면 sid를 계정 저장함으로 바꾸고 그 기기의 상품을 합친다", async () => {
    const { service, repo, device, register } = setup();
    const home = await device();
    await register("me@example.com", PW, home);
    const phone = await device();
    await repo.products.insert(phone, newProduct({ name: "휴대폰에서 담은 것" }));

    const signedIn = await service.logIn(phone, { email: "me@example.com", password: PW });

    expect(signedIn).toEqual({ deviceId: home, merged: 1 });
    expect((await repo.products.list(home)).map((p) => p.name)).toContain("휴대폰에서 담은 것");
    expect(await repo.devices.mergedInto(phone)).toBe(home);
    expect((await service.status(phone)).mergedAway).toBe(true);
  });

  it("ACC-3 이미 계정 저장함인 브라우저에서 다시 로그인해도 그대로", async () => {
    const { service, device, register } = setup();
    const home = await device();
    await register("me@example.com", PW, home);
    expect(await service.logIn(home, { email: "me@example.com", password: PW })).toEqual({ deviceId: home, merged: 0 });
  });

  it("ACC-4 다른 계정의 저장함인 브라우저에서 로그인하면 합치지 않고 바꾸기만 한다", async () => {
    const { service, repo, device, register } = setup();
    const a = await device();
    await register("a@example.com", PW, a);
    await repo.products.insert(a, newProduct({ name: "A의 상품" }));
    const b = await device();
    await register("b@example.com", PW, b);

    const signedIn = await service.logIn(a, { email: "b@example.com", password: PW });

    expect(signedIn).toEqual({ deviceId: b, merged: 0 });
    expect((await repo.products.list(a)).map((p) => p.name)).toEqual(["A의 상품"]);
    expect(await repo.products.list(b)).toEqual([]);
  });

  it("ACC-3 다른 계정의 저장함인 브라우저에서 가입하면 빈 저장함을 새로 만든다", async () => {
    const { service, device, register } = setup();
    const a = await device();
    await register("a@example.com", PW, a);
    const signedIn = await register("b@example.com", PW, a);
    expect(signedIn.deviceId).not.toBe(a);
    expect((await service.status(signedIn.deviceId)).email).toBe("b@example.com");
    expect((await service.status(a)).email).toBe("a@example.com");
  });

  it("ACC-3 틀린 비밀번호와 없는 이메일은 같은 문장", async () => {
    const { service, device, register } = setup();
    await register("me@example.com", PW, await device());
    const wrong = service.logIn(await device(), { email: "me@example.com", password: "wrong-password" });
    const ghost = service.logIn(await device(), { email: "ghost@example.com", password: PW });
    await expect(wrong).rejects.toThrow("이메일이나 비밀번호가 맞지 않아요.");
    await expect(ghost).rejects.toThrow("이메일이나 비밀번호가 맞지 않아요.");
  });

  it("ACC-5 로그아웃하면 새 빈 저장함 코드를 받고 계정 저장함은 그대로 남는다", async () => {
    const { service, repo, device, register } = setup();
    const home = await device();
    await register("me@example.com", PW, home);
    const fresh = service.logOut();
    expect(fresh).not.toBe(home);
    expect(await repo.accounts.deviceOf(fresh, (await repo.accounts.userOf(home))!)).toBe(home);
  });

  it("ACC-6 비밀번호 재설정 메일 → 새 비밀번호로 바꾸고 바로 로그인, 옛 비밀번호는 안 된다", async () => {
    const { service, device, register, lastMail } = setup();
    const home = await device();
    await register("me@example.com", PW, home);
    await service.requestPasswordReset({ email: "me@example.com" });
    expect(lastMail().kind).toBe("reset");

    const other = await device();
    const signedIn = await service.resetPassword(other, { tokenHash: lastMail().tokenHash, password: "new-password-1" });
    expect(signedIn.deviceId).toBe(home);
    await expect(service.logIn(other, { email: "me@example.com", password: PW })).rejects.toThrow();
    await expect(service.logIn(other, { email: "me@example.com", password: "new-password-1" })).resolves.toMatchObject({ deviceId: home });
  });

  it("ACC-6 재설정 링크는 한 번만 쓴다", async () => {
    const { service, device, register, lastMail } = setup();
    await register("me@example.com", PW, await device());
    await service.requestPasswordReset({ email: "me@example.com" });
    const token = lastMail().tokenHash;
    await service.resetPassword(await device(), { tokenHash: token, password: "new-password-1" });
    await expect(service.resetPassword(await device(), { tokenHash: token, password: "new-password-2" })).rejects.toThrow("링크가 만료");
  });

  it("ACC-6 가입하지 않은 이메일로 재설정을 요청해도 같은 응답(메일은 보내지 않는다)", async () => {
    const { service, auth } = setup();
    await expect(service.requestPasswordReset({ email: "ghost@example.com" })).resolves.toBeUndefined();
    expect(auth.outbox).toEqual([]);
  });
});
