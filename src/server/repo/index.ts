import "server-only";
import { getEnv } from "@/lib/env";
import { createMemoryRepo } from "./memory";
import { createSupabaseRepo } from "./supabase";
import type { Repo } from "./types";

export type { Repo } from "./types";

// 개발 서버가 모듈을 다시 읽어도 메모리 데이터가 남도록 globalThis에 둔다.
const g = globalThis as typeof globalThis & { __scrapRepo?: { key: string; repo: Repo } };

/** STORE 값으로 구현을 고른다. 라우트·컴포넌트는 이 함수로만 저장소에 닿는다. */
export function getRepo(): Repo {
  const env = getEnv();
  const key = env.STORE === "memory" ? "memory" : `supabase:${env.SUPABASE_URL}`;
  if (g.__scrapRepo?.key === key) return g.__scrapRepo.repo;

  const repo =
    env.STORE === "memory"
      ? createMemoryRepo()
      : createSupabaseRepo({ url: env.SUPABASE_URL!, serviceRoleKey: env.SUPABASE_SERVICE_ROLE_KEY! });
  g.__scrapRepo = { key, repo };
  return repo;
}
