import { randomBytes, randomUUID, scryptSync, timingSafeEqual } from "node:crypto";
import { AUTH_MESSAGES, AuthInputError, type AuthGateway } from "./types";

/** 보낸 메일(개발·테스트용). 실제로 보내지 않고 링크에 들어갈 token_hash만 남긴다. */
export type MemoryMail = { to: string; kind: "reset"; tokenHash: string };

type User = { id: string; email: string; salt: Buffer; hash: Buffer };

const hashPassword = (password: string, salt: Buffer) => scryptSync(password, salt, 32);

/**
 * STORE=memory용 계정 구현. 개발 서버에서는 비밀번호 재설정 메일 대신 콘솔에 링크 경로를 찍는다
 * (STORE=memory는 로컬 개발 전용이라 배포 로그에 남지 않는다).
 */
export function createMemoryAuth(opts: { log?: boolean } = {}): AuthGateway & { outbox: MemoryMail[] } {
  const users = new Map<string, User>(); // email → user
  const tokens = new Map<string, { userId: string; kind: MemoryMail["kind"] }>();
  const outbox: MemoryMail[] = [];

  const byId = (id: string) => [...users.values()].find((u) => u.id === id) ?? null;
  function send(to: string, kind: MemoryMail["kind"], userId: string) {
    const tokenHash = randomBytes(24).toString("hex");
    tokens.set(tokenHash, { userId, kind });
    outbox.push({ to, kind, tokenHash });
    if (opts.log) {
      console.log(`[auth:memory] 비밀번호 재설정 링크: /reset-password#token_hash=${tokenHash}`);
    }
  }
  function take(tokenHash: string, kind: MemoryMail["kind"]) {
    const t = tokens.get(tokenHash);
    if (!t || t.kind !== kind) throw new AuthInputError(AUTH_MESSAGES.linkExpired);
    tokens.delete(tokenHash);
    return t.userId;
  }

  return {
    outbox,
    async signUp(email, password) {
      if (users.has(email)) throw new AuthInputError(AUTH_MESSAGES.alreadyExists);
      const salt = randomBytes(16);
      const user: User = { id: randomUUID(), email, salt, hash: hashPassword(password, salt) };
      users.set(email, user);
      return { userId: user.id };
    },
    async signIn(email, password) {
      const user = users.get(email);
      if (!user || !timingSafeEqual(user.hash, hashPassword(password, user.salt))) {
        throw new AuthInputError(AUTH_MESSAGES.invalidCredentials);
      }
      return { userId: user.id };
    },
    async sendPasswordReset(email) {
      const user = users.get(email);
      if (user) send(email, "reset", user.id);
    },
    async resetPassword(tokenHash, password) {
      const userId = take(tokenHash, "reset");
      const user = byId(userId);
      if (!user) throw new AuthInputError(AUTH_MESSAGES.linkExpired);
      if (timingSafeEqual(user.hash, hashPassword(password, user.salt))) throw new AuthInputError(AUTH_MESSAGES.samePassword);
      user.salt = randomBytes(16);
      user.hash = hashPassword(password, user.salt);
      return { userId };
    },
    async getEmail(userId) {
      return byId(userId)?.email ?? null;
    },
  };
}
