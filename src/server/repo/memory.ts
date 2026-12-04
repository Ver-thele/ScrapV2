import type { Device } from "@/domain/device";
import { LAST_SEEN_INTERVAL_MS, type Repo } from "./types";

/** STORE=memory: Supabase 없이 개발·테스트할 때 쓰는 구현. 프로세스가 끝나면 사라진다. */
export function createMemoryRepo(): Repo {
  const devices = new Map<string, Device>();

  return {
    devices: {
      async ensure(deviceId, now = new Date()) {
        const iso = now.toISOString();
        const row = devices.get(deviceId);
        if (!row) {
          devices.set(deviceId, { id: deviceId, createdAt: iso, lastSeenAt: iso });
          return;
        }
        if (now.getTime() - Date.parse(row.lastSeenAt) >= LAST_SEEN_INTERVAL_MS) {
          devices.set(deviceId, { ...row, lastSeenAt: iso });
        }
      },
      async exists(deviceId) {
        return devices.has(deviceId);
      },
      async get(deviceId) {
        const row = devices.get(deviceId);
        return row ? { ...row } : null;
      },
    },
  };
}
