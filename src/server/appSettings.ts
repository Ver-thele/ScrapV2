import "server-only";
import { createClient } from "@supabase/supabase-js";
import { getEnv } from "@/lib/env";

/**
 * 다시 배포하지 않고 바꾸는 운영 설정(Supabase public.app_settings).
 * 지금은 아이폰 단축어 iCloud 링크 하나만 쓴다(SPEC §7.3).
 * 표에 값이 없거나, 읽기에 실패하거나, STORE=memory면 env NEXT_PUBLIC_IOS_SHORTCUT_URL을 쓴다.
 * 값은 1분 동안 이 인스턴스에 기억해 두고, 화면을 열 때마다 DB에 들르지 않는다.
 */
const SHORTCUT_KEY = "ios_shortcut_url";
const TTL_MS = 60_000;
/** iCloud 단축어 링크만 받는다(엉뚱한 주소로 사용자를 보내지 않게). */
const ICLOUD_SHORTCUT_RE = /^https:\/\/www\.icloud\.com\/shortcuts\/[0-9a-f]{32}\/?$/i;

/** DB에서 읽은 값만 1분 기억한다. env 대체값은 매번 새로 읽는다(테스트·배포 설정이 바로 반영되게). */
let cache: { dbValue: string | null; at: number; key: string } | null = null;

export async function getIosShortcutUrl(now = Date.now()): Promise<string | undefined> {
  const env = getEnv();
  const fallback = env.NEXT_PUBLIC_IOS_SHORTCUT_URL;
  if (env.STORE !== "supabase" || !env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) return fallback;

  const key = env.SUPABASE_URL;
  if (!cache || cache.key !== key || now - cache.at >= TTL_MS) {
    cache = { dbValue: await readShortcutUrl(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY), at: now, key };
  }
  return cache.dbValue ?? fallback;
}

async function readShortcutUrl(url: string, serviceRoleKey: string): Promise<string | null> {
  try {
    const db = createClient(url, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
    const { data, error } = await db
      .from("app_settings")
      .select("value")
      .eq("key", SHORTCUT_KEY)
      .maybeSingle<{ value: string }>();
    if (error) {
      console.error(`[appSettings] 읽기 실패: ${error.code}`);
      return null;
    }
    const value = data?.value.trim();
    return value && ICLOUD_SHORTCUT_RE.test(value) ? value : null;
  } catch (e) {
    console.error(`[appSettings] 읽기 실패: ${e instanceof Error ? e.name : "unknown"}`);
    return null;
  }
}
