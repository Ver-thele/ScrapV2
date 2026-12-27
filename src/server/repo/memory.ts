import { randomUUID } from "node:crypto";
import type { Trigger } from "@/domain/alert";
import type { Device } from "@/domain/device";
import { ONCE_PER_DEVICE, type StoredEvent } from "@/domain/event";
import type { Product } from "@/domain/product";
import {
  AccountConflictError,
  DuplicateUrlError,
  type EmailSend,
  IMAGE_NAME_RE,
  imageRouteFor,
  isOwnImagePath,
  LAST_SEEN_INTERVAL_MS,
  type NewProduct,
  type Repo,
} from "./types";

/** 메모리 행: 도메인 Product + 기기·Storage 경로(밖으로 내보내지 않는다). */
type Row = { deviceId: string; imagePath: string | null; product: Product };

/** STORE=memory: Supabase 없이 개발·테스트할 때 쓰는 구현. 프로세스가 끝나면 사라진다. */
export function createMemoryRepo(): Repo {
  const devices = new Map<string, Device>();
  const products = new Map<string, Row>();
  const images = new Map<string, Uint8Array>(); // key = Storage 경로
  const log: { deviceId: string; at: number; ok: boolean }[] = [];
  const triggers = new Map<string, { deviceId: string; trigger: Trigger }>();
  const dismissals = new Map<string, Set<string>>(); // deviceId → alert_key
  const mergedTo = new Map<string, string>(); // deviceId → 합쳐진 계정 저장함(devices.merged_into)
  const accounts = new Map<string, string>(); // userId → deviceId
  const events: (StoredEvent & { deviceId: string })[] = [];

  const emailAlerts = new Map<string, { at: string | null; token: string }>(); // userId → accounts.email_alerts_*
  const emailSends = new Map<string, EmailSend & { at: string; sentAt: string | null }>();

  /** 계정 저장함 기기의 알림 설정. 계정이 아니면 null. */
  const alertsOf = (deviceId: string) => {
    for (const [userId, d] of accounts) {
      if (d === deviceId) return emailAlerts.get(userId) ?? null;
    }
    return null;
  };
  /** email_sends.product_id는 on delete cascade: 영구 삭제된 상품의 발송 기록은 없는 것이다. */
  const liveSends = () => [...emailSends.values()].filter((s) => products.has(s.productId));

  const own = (deviceId: string, id: string): Row | null => {
    const row = products.get(id);
    return row && row.deviceId === deviceId ? row : null;
  };
  const out = (row: Row): Product => structuredClone(row.product);

  function toProduct(input: NewProduct, iso: string): Product {
    const { imagePath, ...rest } = input;
    return {
      ...structuredClone(rest),
      id: randomUUID(),
      imageUrl: imagePath ? imageRouteFor(imagePath) : rest.imageUrl,
      status: "saved",
      mustBuy: false,
      mustBuyNote: null,
      mustBuyAt: null,
      deletedAt: null,
      createdAt: iso,
      updatedAt: iso,
    };
  }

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
      async mergedInto(deviceId) {
        return mergedTo.get(deviceId) ?? null;
      },
      async merge(deviceId, toDeviceId) {
        if (deviceId === toDeviceId) return { products: 0, triggers: 0 };
        // 0004 merge_devices와 같은 순서: 같은 링크는 지우고, 나머지는 옮기고, 썸네일 경로를 바꾼다
        const targetUrls = new Set<string>();
        for (const r of products.values()) if (r.deviceId === toDeviceId && r.product.url !== null) targetUrls.add(r.product.url);
        let moved = 0;
        for (const [id, row] of [...products.entries()]) {
          if (row.deviceId !== deviceId) continue;
          if (row.product.url !== null && targetUrls.has(row.product.url)) {
            products.delete(id);
            if (row.imagePath) images.delete(row.imagePath);
            continue;
          }
          row.deviceId = toDeviceId;
          if (row.imagePath) {
            const name = row.imagePath.slice(row.imagePath.indexOf("/") + 1);
            const next = `${toDeviceId}/${name}`;
            const data = images.get(row.imagePath);
            if (data) images.set(next, data);
            images.delete(row.imagePath);
            row.imagePath = next;
            row.product.imageUrl = imageRouteFor(next);
          }
          moved += 1;
        }
        let movedTriggers = 0;
        for (const row of triggers.values()) {
          if (row.deviceId !== deviceId) continue;
          row.deviceId = toDeviceId;
          movedTriggers += 1;
        }
        const from = dismissals.get(deviceId);
        if (from) {
          const to = dismissals.get(toDeviceId) ?? new Set<string>();
          for (const k of from) to.add(k);
          dismissals.set(toDeviceId, to);
          dismissals.delete(deviceId);
        }
        for (const [id, target] of [...mergedTo.entries()]) if (target === deviceId) mergedTo.set(id, toDeviceId);
        mergedTo.set(deviceId, toDeviceId);
        return { products: moved, triggers: movedTriggers };
      },
    },

    accounts: {
      async userOf(deviceId) {
        for (const [userId, d] of accounts) if (d === deviceId) return userId;
        return null;
      },
      async deviceOf(_deviceId, userId) {
        return accounts.get(userId) ?? null;
      },
      async bind(deviceId, userId) {
        const existing = accounts.get(userId);
        if (existing) return existing;
        for (const [other, d] of accounts) if (d === deviceId && other !== userId) throw new AccountConflictError();
        accounts.set(userId, deviceId);
        emailAlerts.set(userId, { at: null, token: randomUUID() });
        return deviceId;
      },
    },

    products: {
      async list(deviceId) {
        return [...products.values()]
          .filter((r) => r.deviceId === deviceId && r.product.deletedAt === null)
          .sort((a, b) => b.product.createdAt.localeCompare(a.product.createdAt))
          .map(out);
      },
      async get(deviceId, id) {
        const row = own(deviceId, id);
        return row ? out(row) : null;
      },
      async findByUrl(deviceId, url) {
        for (const row of products.values()) {
          if (row.deviceId === deviceId && row.product.url === url) return out(row);
        }
        return null;
      },
      async insert(deviceId, input, now = new Date()) {
        if (input.url !== null) {
          for (const row of products.values()) {
            if (row.deviceId === deviceId && row.product.url === input.url) throw new DuplicateUrlError();
          }
        }
        const product = toProduct(input, now.toISOString());
        const row: Row = { deviceId, imagePath: input.imagePath, product };
        products.set(product.id, row);
        return out(row);
      },
      async update(deviceId, id, patch, now = new Date()) {
        const row = own(deviceId, id);
        if (!row) return null;
        // CARD-7: 바꾸기 전에 중복을 본다(Supabase의 (device_id, url) 유일 인덱스와 같은 규칙, 휴지통 포함)
        if (patch.link !== undefined) {
          for (const other of products.values()) {
            if (other.deviceId === deviceId && other.product.id !== id && other.product.url === patch.link.url) {
              throw new DuplicateUrlError();
            }
          }
          row.product.url = patch.link.url;
          row.product.source = patch.link.source;
        }
        if (patch.status !== undefined) row.product.status = patch.status;
        if (patch.discount !== undefined) row.product.discount = structuredClone(patch.discount);
        if (patch.mustBuy !== undefined) row.product.mustBuy = patch.mustBuy;
        if (patch.mustBuyNote !== undefined) row.product.mustBuyNote = patch.mustBuyNote;
        if (patch.mustBuyAt !== undefined) row.product.mustBuyAt = patch.mustBuyAt;
        row.product.updatedAt = now.toISOString();
        return out(row);
      },
      async softDelete(deviceId, id, now = new Date()) {
        const row = own(deviceId, id);
        if (!row || row.product.deletedAt !== null) return null;
        row.product.deletedAt = now.toISOString();
        row.product.updatedAt = now.toISOString();
        return out(row);
      },
      async restore(deviceId, id, now = new Date()) {
        const row = own(deviceId, id);
        if (!row || row.product.deletedAt === null) return null;
        row.product.deletedAt = null;
        row.product.updatedAt = now.toISOString();
        return out(row);
      },
      async listTrash(deviceId) {
        return [...products.values()]
          .filter((r) => r.deviceId === deviceId && r.product.deletedAt !== null)
          .sort((a, b) => b.product.deletedAt!.localeCompare(a.product.deletedAt!))
          .map(out);
      },
      async countTrash(deviceId, expiredAtOrBeforeIso) {
        const cutoff = expiredAtOrBeforeIso === undefined ? -Infinity : Date.parse(expiredAtOrBeforeIso);
        let n = 0;
        for (const r of products.values()) {
          if (r.deviceId !== deviceId || r.product.deletedAt === null) continue;
          if (Date.parse(r.product.deletedAt) <= cutoff) continue;
          n += 1;
        }
        return n;
      },
      async purge(deviceId, id) {
        const row = own(deviceId, id);
        if (!row || row.product.deletedAt === null) return null;
        products.delete(id);
        return { imagePath: row.imagePath };
      },
      async purgeTrash(deviceId, olderThanIso) {
        const cutoff = olderThanIso === undefined ? Infinity : Date.parse(olderThanIso);
        const imagePaths: string[] = [];
        let count = 0;
        for (const [id, row] of [...products.entries()]) {
          if (row.deviceId !== deviceId || row.product.deletedAt === null) continue;
          if (Date.parse(row.product.deletedAt) > cutoff) continue;
          products.delete(id);
          count += 1;
          if (row.imagePath) imagePaths.push(row.imagePath);
        }
        return { count, imagePaths };
      },
    },

    images: {
      async save(deviceId, webp) {
        const path = `${deviceId}/${randomUUID()}.webp`;
        images.set(path, new Uint8Array(webp));
        return path;
      },
      async read(deviceId, name) {
        if (!IMAGE_NAME_RE.test(name)) return null;
        const data = images.get(`${deviceId}/${name}`);
        return data ? new Uint8Array(data) : null;
      },
      async remove(deviceId, path) {
        if (isOwnImagePath(deviceId, path)) images.delete(path);
      },
    },

    analysis: {
      async record(deviceId, ok, at = new Date()) {
        log.push({ deviceId, ok, at: at.getTime() });
      },
      async countSince(deviceId, sinceIso) {
        const since = Date.parse(sinceIso);
        return log.filter((l) => l.deviceId === deviceId && l.at >= since).length;
      },
      async countGlobalSince(_deviceId, sinceIso) {
        const since = Date.parse(sinceIso);
        return log.filter((l) => l.at >= since).length;
      },
    },

    triggers: {
      async list(deviceId) {
        return [...triggers.values()]
          .filter((r) => r.deviceId === deviceId)
          .map((r) => ({ ...r.trigger }))
          .sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt));
      },
      async insert(deviceId, input, now = new Date()) {
        const trigger: Trigger = { id: randomUUID(), ...input, interpretation: input.interpretation ?? null, dismissed: false, createdAt: now.toISOString() };
        triggers.set(trigger.id, { deviceId, trigger });
        return { ...trigger };
      },
      async setDismissed(deviceId, id, dismissed) {
        const row = triggers.get(id);
        if (!row || row.deviceId !== deviceId) return null;
        row.trigger.dismissed = dismissed;
        return { ...row.trigger };
      },
      async setDate(deviceId, id, date, notifyOn) {
        const row = triggers.get(id);
        if (!row || row.deviceId !== deviceId) return null;
        row.trigger.date = date;
        row.trigger.notifyOn = notifyOn;
        return { ...row.trigger };
      },
      async remove(deviceId, id) {
        const row = triggers.get(id);
        if (!row || row.deviceId !== deviceId) return false;
        triggers.delete(id);
        return true;
      },
    },

    dismissals: {
      async listKeys(deviceId) {
        return [...(dismissals.get(deviceId) ?? [])];
      },
      async add(deviceId, key) {
        const set = dismissals.get(deviceId) ?? new Set<string>();
        set.add(key);
        dismissals.set(deviceId, set);
      },
    },

    events: {
      async record(deviceId, event, at = new Date()) {
        const dedupeKey = ONCE_PER_DEVICE[event.name] ?? null;
        if (dedupeKey && events.some((e) => e.deviceId === deviceId && e.dedupeKey === dedupeKey)) return;
        events.push({ deviceId, name: event.name, props: structuredClone(event.props), dedupeKey, occurredAt: at.toISOString() });
      },
      async list(deviceId) {
        return events
          .filter((e) => e.deviceId === deviceId)
          .sort((a, b) => a.occurredAt.localeCompare(b.occurredAt))
          .map(({ deviceId: _d, ...e }) => structuredClone(e));
      },
    },

    emailAlerts: {
      async isOn(deviceId) {
        const row = alertsOf(deviceId);
        return row ? row.at !== null : null;
      },
      async set(deviceId, on, now = new Date()) {
        const row = alertsOf(deviceId);
        if (!row || (row.at !== null) === on) return false;
        row.at = on ? now.toISOString() : null;
        return true;
      },
      async sends(deviceId) {
        return liveSends()
          .filter((s) => s.deviceId === deviceId)
          .map(({ productId, kind, at }) => ({ productId, kind, at }));
      },
      async claim(deviceId, productId, kind, now = new Date()) {
        if (!own(deviceId, productId)) return null;
        if (liveSends().some((s) => s.productId === productId && s.kind === kind)) return null;
        const id = randomUUID();
        emailSends.set(id, { id, deviceId, productId, kind, at: now.toISOString(), sentAt: null });
        return id;
      },
      async markSent(deviceId, sendId, now = new Date()) {
        const row = emailSends.get(sendId);
        if (row && row.deviceId === deviceId) row.sentAt = now.toISOString();
      },
      async release(deviceId, sendId) {
        const row = emailSends.get(sendId);
        if (row && row.deviceId === deviceId && row.sentAt === null) emailSends.delete(sendId);
      },
      async recipients() {
        return [...accounts].flatMap(([userId, deviceId]) => {
          const row = emailAlerts.get(userId);
          return row && row.at !== null ? [{ deviceId, userId, offToken: row.token }] : [];
        });
      },
      async findSend(sendId) {
        const row = liveSends().find((s) => s.id === sendId);
        return row ? { id: row.id, deviceId: row.deviceId, productId: row.productId, kind: row.kind } : null;
      },
      async offByToken(token) {
        for (const [userId, row] of emailAlerts) {
          if (row.token !== token || row.at === null) continue;
          row.at = null;
          return accounts.get(userId) ?? null;
        }
        return null;
      },
    },
  };
}
