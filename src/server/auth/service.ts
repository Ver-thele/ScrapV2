import { randomUUID } from "node:crypto";
import {
  EmailSchema,
  ForgotRequestSchema,
  LoginRequestSchema,
  PASSWORD_MAX,
  PASSWORD_MIN,
  ResetRequestSchema,
  SignupRequestSchema,
  TokenHashSchema,
} from "@/domain/auth";
import type { DeviceCode } from "@/domain/device";
import type { Repo } from "@/server/repo/types";
import { AUTH_MESSAGES, AuthInputError, type AuthGateway } from "./types";

/** 로그인 결과: 이 브라우저가 쓸 저장함(sid 쿠키로 넣을 값)과 합친 상품 수. */
export type SignedIn = { deviceId: DeviceCode; merged: number };

export type AccountStatus = {
  /** 이 기기가 계정 저장함이면 그 계정의 이메일. */
  email: string | null;
  signedIn: boolean;
  /** 이 기기의 저장함이 계정으로 합쳐져서 지금은 비어 있다(로그인하면 다시 보인다). */
  mergedAway: boolean;
};

export interface AccountService {
  /** 가입하고 바로 로그인한다(확인 메일 없음, ACC-1). */
  signUp(currentDeviceId: DeviceCode | null, input: unknown): Promise<SignedIn>;
  logIn(currentDeviceId: DeviceCode | null, input: unknown): Promise<SignedIn>;
  requestPasswordReset(input: unknown): Promise<void>;
  resetPassword(currentDeviceId: DeviceCode | null, input: unknown): Promise<SignedIn>;
  /** 로그아웃: 이 브라우저가 새로 쓸 빈 저장함 코드. 계정 저장함은 그대로 남는다. */
  logOut(): DeviceCode;
  status(deviceId: DeviceCode): Promise<AccountStatus>;
}

const PASSWORD_SHORT = `비밀번호는 ${PASSWORD_MIN}자 이상으로 해 주세요.`;
const PASSWORD_LONG = `비밀번호는 ${PASSWORD_MAX}자 이하로 해 주세요.`;

function parseEmail(raw: unknown): string {
  const email = EmailSchema.safeParse(raw);
  if (!email.success) throw new AuthInputError(AUTH_MESSAGES.invalidEmail);
  return email.data;
}

function parseNewPassword(raw: string): string {
  if (raw.length < PASSWORD_MIN) throw new AuthInputError(PASSWORD_SHORT);
  if (raw.length > PASSWORD_MAX) throw new AuthInputError(PASSWORD_LONG);
  return raw;
}

function parseTokenHash(raw: unknown): string {
  const t = TokenHashSchema.safeParse(raw);
  if (!t.success) throw new AuthInputError(AUTH_MESSAGES.linkExpired);
  return t.data;
}

function body<T>(schema: { safeParse(v: unknown): { success: true; data: T } | { success: false } }, input: unknown): T {
  const parsed = schema.safeParse(input);
  if (!parsed.success) throw new AuthInputError("입력한 내용을 다시 확인해 주세요.");
  return parsed.data;
}

/**
 * SPEC §4.1 이메일 계정(선택). 계정 하나 = 저장함(기기) 하나.
 * 로그인하면 이 브라우저의 sid를 계정 저장함으로 바꾸고, 이 브라우저에서 담아 둔 것은 계정 저장함으로 합친다.
 * 다른 계정의 저장함이거나 이미 합쳐진 기기는 합치지 않는다(남의 저장함·옛 단축어 코드를 끌어오지 않게).
 */
export function createAccountService(deps: { repo: Repo; auth: AuthGateway }): AccountService {
  const { repo, auth } = deps;

  /** 계정에 붙이지 않은, 아직 쓰는 이 브라우저의 기기인지(합칠 수 있는지). */
  async function isFreeDevice(deviceId: DeviceCode): Promise<boolean> {
    if (!(await repo.devices.exists(deviceId))) return false;
    if (await repo.accounts.userOf(deviceId)) return false;
    return (await repo.devices.mergedInto(deviceId)) === null;
  }

  async function attach(current: DeviceCode | null, userId: string): Promise<SignedIn> {
    const free = current !== null && (await isFreeDevice(current));
    const home = await repo.accounts.deviceOf(current ?? userId, userId);

    if (home) {
      if (current === home) return { deviceId: home, merged: 0 };
      const merged = free ? (await repo.devices.merge(current!, home)).products : 0;
      await repo.devices.ensure(home);
      return { deviceId: home, merged };
    }

    // 처음 로그인: 이 브라우저의 저장함을 계정 저장함으로 삼는다. 쓸 수 없으면 빈 저장함을 새로 만든다.
    const base = free ? current! : randomUUID();
    if (!free) await repo.devices.ensure(base);
    const winner = await repo.accounts.bind(base, userId);
    // 다른 요청이 먼저 묶었으면(동시에 두 번 로그인) 그쪽으로 합친다
    const merged = winner !== base && free ? (await repo.devices.merge(base, winner)).products : 0;
    return { deviceId: winner, merged };
  }

  return {
    async signUp(current, input) {
      const b = body(SignupRequestSchema, input);
      const email = parseEmail(b.email);
      const { userId } = await auth.signUp(email, parseNewPassword(b.password));
      const signedIn = await attach(current, userId);
      // LOG-3 사용 지표: 계정 저장함 기기로 한 번. 기록에 실패해도 가입은 성공이다(LOG-7)
      await repo.events.record(signedIn.deviceId, { name: "signed_up", props: {} }).catch((e: unknown) => {
        console.error(`[events] 기록 실패: ${e instanceof Error ? e.name : "unknown"}`);
      });
      return signedIn;
    },

    async logIn(current, input) {
      const b = body(LoginRequestSchema, input);
      const email = parseEmail(b.email);
      if (b.password === "" || b.password.length > PASSWORD_MAX) throw new AuthInputError(AUTH_MESSAGES.invalidCredentials);
      const { userId } = await auth.signIn(email, b.password);
      return attach(current, userId);
    },

    async requestPasswordReset(input) {
      const b = body(ForgotRequestSchema, input);
      await auth.sendPasswordReset(parseEmail(b.email));
    },

    async resetPassword(current, input) {
      const b = body(ResetRequestSchema, input);
      const tokenHash = parseTokenHash(b.tokenHash);
      const { userId } = await auth.resetPassword(tokenHash, parseNewPassword(b.password));
      return attach(current, userId);
    },

    logOut() {
      return randomUUID();
    },

    async status(deviceId) {
      const userId = await repo.accounts.userOf(deviceId);
      if (userId) return { email: await auth.getEmail(userId), signedIn: true, mergedAway: false };
      return { email: null, signedIn: false, mergedAway: (await repo.devices.mergedInto(deviceId)) !== null };
    },
  };
}
