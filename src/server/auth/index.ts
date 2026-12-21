import "server-only";
import { getEnv } from "@/lib/env";
import { getRepo } from "@/server/repo";
import { createMemoryAuth } from "./memory";
import { createAccountService, type AccountService } from "./service";
import { createSupabaseAuth } from "./supabase";
import type { AuthGateway } from "./types";

export type { AccountService } from "./service";

const g = globalThis as typeof globalThis & { __scrapAuth?: { key: string; auth: AuthGateway } };

/** STORE 값으로 계정 구현을 고른다(getRepo와 같은 방식). */
export function getAuthGateway(): AuthGateway {
  const env = getEnv();
  const key = env.STORE === "memory" ? "memory" : `supabase:${env.SUPABASE_URL}`;
  if (g.__scrapAuth?.key === key) return g.__scrapAuth.auth;
  const auth =
    env.STORE === "memory"
      ? createMemoryAuth({ log: process.env.NODE_ENV !== "test" && process.env.VITEST === undefined })
      : createSupabaseAuth({ url: env.SUPABASE_URL!, serviceRoleKey: env.SUPABASE_SERVICE_ROLE_KEY! });
  g.__scrapAuth = { key, auth };
  return auth;
}

/** 라우트·화면은 이 함수로만 계정 기능에 닿는다. */
export function getAccountService(): AccountService {
  return createAccountService({ repo: getRepo(), auth: getAuthGateway() });
}
