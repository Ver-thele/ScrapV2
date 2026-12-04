import "server-only";
import { createClient, type PostgrestError } from "@supabase/supabase-js";
import type { Device } from "@/domain/device";
import { LAST_SEEN_INTERVAL_MS, RepoError, type Repo } from "./types";

type DeviceRow = { id: string; created_at: string; last_seen_at: string };

function toDevice(row: DeviceRow): Device {
  return {
    id: row.id,
    createdAt: new Date(row.created_at).toISOString(),
    lastSeenAt: new Date(row.last_seen_at).toISOString(),
  };
}

/**
 * 코드와 메시지만 남긴다. 행 값이 담길 수 있는 details·hint는 남기지 않는다.
 * 메시지에 혹시 UUID(기기 코드 등)가 섞이면 가린다.
 */
function fail(op: string, error: PostgrestError): never {
  const message = (error.message ?? "").replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, "<uuid>");
  console.error(`[repo] ${op} 실패 (code=${error.code}) ${message}`);
  throw new RepoError();
}

/** STORE=supabase: service role 키로 서버에서만 접근한다(RLS는 켜져 있고 정책은 없다). */
export function createSupabaseRepo(opts: { url: string; serviceRoleKey: string }): Repo {
  const db = createClient(opts.url, opts.serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });

  // 같은 인스턴스 안에서는 하루 한 번만 DB에 들른다.
  const touchedAt = new Map<string, number>();

  return {
    devices: {
      async ensure(deviceId, now = new Date()) {
        const last = touchedAt.get(deviceId);
        if (last !== undefined && now.getTime() - last < LAST_SEEN_INTERVAL_MS) return;

        const iso = now.toISOString();
        const inserted = await db
          .from("devices")
          .upsert({ id: deviceId, created_at: iso, last_seen_at: iso }, { onConflict: "id", ignoreDuplicates: true });
        if (inserted.error) fail("devices.ensure.insert", inserted.error);

        const cutoff = new Date(now.getTime() - LAST_SEEN_INTERVAL_MS).toISOString();
        const touched = await db
          .from("devices")
          .update({ last_seen_at: iso })
          .eq("id", deviceId)
          .lte("last_seen_at", cutoff);
        if (touched.error) fail("devices.ensure.touch", touched.error);

        touchedAt.set(deviceId, now.getTime());
      },
      async exists(deviceId) {
        const { count, error } = await db
          .from("devices")
          .select("id", { count: "exact", head: true })
          .eq("id", deviceId);
        if (error) fail("devices.exists", error);
        return (count ?? 0) > 0;
      },
      async get(deviceId) {
        const { data, error } = await db
          .from("devices")
          .select("id, created_at, last_seen_at")
          .eq("id", deviceId)
          .maybeSingle<DeviceRow>();
        if (error) fail("devices.get", error);
        return data ? toDevice(data) : null;
      },
    },
  };
}
