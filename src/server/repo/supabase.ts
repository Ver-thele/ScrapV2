import "server-only";
import { randomUUID } from "node:crypto";
import { createClient, type PostgrestError } from "@supabase/supabase-js";
import { TriggerSchema, type Trigger } from "@/domain/alert";
import type { Device } from "@/domain/device";
import { EmailAlertKindSchema } from "@/domain/emailAlert";
import { ONCE_PER_DEVICE, StoredEventSchema, type StoredEvent } from "@/domain/event";
import { ProductSchema, type Product } from "@/domain/product";
import {
  AccountConflictError,
  DuplicateUrlError,
  IMAGE_NAME_RE,
  imageRouteFor,
  isOwnImagePath,
  LAST_SEEN_INTERVAL_MS,
  RepoError,
  UUID_RE,
  type EmailRecipient,
  type NewProduct,
  type Repo,
} from "./types";

type DeviceRow = { id: string; created_at: string; last_seen_at: string };

type ProductRow = {
  id: string;
  device_id: string;
  source: string;
  url: string | null;
  name: string;
  brand: string | null;
  image_url: string | null;
  image_path: string | null;
  price: number;
  original_price: number | null;
  category_main: string;
  category_sub: string;
  season: string[];
  color: string | null;
  formality: string | null;
  style_tags: string[];
  is_on_sale: boolean;
  sale_price: number | null;
  discount_ends_at: string | null;
  discount_fetched_at: string;
  status: string;
  must_buy: boolean;
  must_buy_note: string | null;
  must_buy_at: string | null;
  deleted_at: string | null;
  created_at: string;
  updated_at: string;
};

type TriggerRow = {
  id: string;
  device_id: string;
  text: string;
  title: string;
  event_date: string;
  notify_on: string;
  dismissed: boolean;
  created_at: string;
  interpretation: unknown;
};
/** interpretation 칸은 0003_mvp.sql에서 더했다. */
const TRIGGER_COLUMNS = "id, device_id, text, title, event_date, notify_on, dismissed, created_at, interpretation";

/** DB 행 → 도메인. date 컬럼은 KST 달력 날짜 "YYYY-MM-DD" 그대로 온다. */
function toTrigger(row: TriggerRow): Trigger {
  return TriggerSchema.parse({
    id: row.id,
    text: row.text,
    title: row.title,
    date: row.event_date,
    notifyOn: row.notify_on,
    dismissed: row.dismissed,
    createdAt: new Date(row.created_at).toISOString(),
    interpretation: row.interpretation ?? null,
  });
}

const PRODUCT_COLUMNS =
  "id, device_id, source, url, name, brand, image_url, image_path, price, original_price, category_main, category_sub, season, color, formality, style_tags, is_on_sale, sale_price, discount_ends_at, discount_fetched_at, status, must_buy, must_buy_note, must_buy_at, deleted_at, created_at, updated_at";

const BUCKET = "thumbnails";

const iso = (v: string | null) => (v === null ? null : new Date(v).toISOString());

function toDevice(row: DeviceRow): Device {
  return {
    id: row.id,
    createdAt: new Date(row.created_at).toISOString(),
    lastSeenAt: new Date(row.last_seen_at).toISOString(),
  };
}

/** DB 행 → 도메인. Storage 경로(기기 코드 포함)는 화면용 주소로 바꾸고 내보내지 않는다. */
function toProduct(row: ProductRow): Product {
  return ProductSchema.parse({
    id: row.id,
    source: row.source,
    url: row.url,
    name: row.name,
    brand: row.brand,
    imageUrl: row.image_path ? imageRouteFor(row.image_path) : row.image_url,
    price: row.price,
    originalPrice: row.original_price,
    currency: "KRW",
    category: { main: row.category_main, sub: row.category_sub },
    attributes: { season: row.season, color: row.color, formality: row.formality, style_tags: row.style_tags },
    discount: {
      isOnSale: row.is_on_sale,
      salePrice: row.sale_price,
      endsAt: iso(row.discount_ends_at),
      fetchedAt: iso(row.discount_fetched_at),
    },
    status: row.status,
    mustBuy: row.must_buy,
    mustBuyNote: row.must_buy_note,
    mustBuyAt: iso(row.must_buy_at),
    deletedAt: iso(row.deleted_at),
    createdAt: iso(row.created_at),
    updatedAt: iso(row.updated_at),
  });
}

function toInsertRow(deviceId: string, p: NewProduct, now: string) {
  return {
    device_id: deviceId,
    source: p.source,
    url: p.url,
    name: p.name,
    brand: p.brand,
    image_url: p.imagePath ? null : p.imageUrl,
    image_path: p.imagePath,
    price: p.price,
    original_price: p.originalPrice,
    category_main: p.category.main,
    category_sub: p.category.sub,
    season: p.attributes.season,
    color: p.attributes.color,
    formality: p.attributes.formality,
    style_tags: p.attributes.style_tags,
    is_on_sale: p.discount.isOnSale,
    sale_price: p.discount.salePrice,
    discount_ends_at: p.discount.endsAt,
    discount_fetched_at: p.discount.fetchedAt,
    created_at: now,
    updated_at: now,
  };
}

/** 메시지 안의 UUID(기기 코드 등)를 가린다. */
const maskUuid = (s: string) => s.replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, "<uuid>");

/**
 * 코드와 메시지만 남긴다. 행 값이 담길 수 있는 details·hint는 남기지 않는다.
 * 메시지에 혹시 UUID(기기 코드 등)가 섞이면 가린다.
 */
function fail(op: string, error: Pick<PostgrestError, "code" | "message">): never {
  console.error(`[repo] ${op} 실패 (code=${error.code ?? "-"}) ${maskUuid(error.message ?? "")}`);
  throw new RepoError();
}

/** STORE=supabase: service role 키로 서버에서만 접근한다(RLS는 켜져 있고 정책은 없다). */
export function createSupabaseRepo(opts: { url: string; serviceRoleKey: string }): Repo {
  const db = createClient(opts.url, opts.serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const bucket = () => db.storage.from(BUCKET);

  // 같은 인스턴스 안에서는 하루 한 번만 DB에 들른다.
  const touchedAt = new Map<string, number>();

  /** 이 기기의 행 하나를 고친다. 없으면 null. */
  async function patchOne(
    op: string,
    deviceId: string,
    id: string,
    values: Record<string, unknown>,
    extra?: (q: ReturnType<ReturnType<typeof db.from>["update"]>) => typeof q,
  ): Promise<Product | null> {
    if (!UUID_RE.test(id)) return null;
    let q = db.from("products").update(values).eq("device_id", deviceId).eq("id", id);
    if (extra) q = extra(q);
    const { data, error } = await q.select(PRODUCT_COLUMNS).maybeSingle<ProductRow>();
    if (error?.code === "23505") throw new DuplicateUrlError(); // CARD-7 링크 바꾸기: (device_id, url) 유일 인덱스
    if (error) fail(op, error);
    return data ? toProduct(data) : null;
  }

  return {
    devices: {
      async ensure(deviceId, now = new Date()) {
        const last = touchedAt.get(deviceId);
        if (last !== undefined && now.getTime() - last < LAST_SEEN_INTERVAL_MS) return;

        const nowIso = now.toISOString();
        const inserted = await db
          .from("devices")
          .upsert({ id: deviceId, created_at: nowIso, last_seen_at: nowIso }, { onConflict: "id", ignoreDuplicates: true });
        if (inserted.error) fail("devices.ensure.insert", inserted.error);

        const cutoff = new Date(now.getTime() - LAST_SEEN_INTERVAL_MS).toISOString();
        const touched = await db
          .from("devices")
          .update({ last_seen_at: nowIso })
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
      async mergedInto(deviceId) {
        const { data, error } = await db
          .from("devices")
          .select("merged_into")
          .eq("id", deviceId)
          .maybeSingle<{ merged_into: string | null }>();
        if (error) fail("devices.mergedInto", error);
        return data?.merged_into ?? null;
      },
      async merge(deviceId, toDeviceId) {
        if (deviceId === toDeviceId) return { products: 0, triggers: 0 };

        // 1) 썸네일을 새 기기 폴더로 먼저 복사한다(복사가 실패하면 DB는 건드리지 않는다).
        const withImages = await db
          .from("products")
          .select("image_path")
          .eq("device_id", deviceId)
          .not("image_path", "is", null)
          .returns<{ image_path: string }[]>();
        if (withImages.error) fail("devices.merge.images", withImages.error);
        const moves: { from: string; to: string }[] = [];
        for (const { image_path: from } of withImages.data ?? []) {
          if (!isOwnImagePath(deviceId, from)) continue;
          moves.push({ from, to: `${toDeviceId}/${from.slice(deviceId.length + 1)}` });
        }
        const copied: string[] = [];
        for (const m of moves) {
          const { error } = await bucket().copy(m.from, m.to);
          if (error) {
            if (copied.length) await bucket().remove(copied);
            fail("devices.merge.copy", { code: "storage", message: error.message });
          }
          copied.push(m.to);
        }

        // 2) 상품·일정·확인한 알림을 한 트랜잭션으로 옮긴다(0004 merge_devices).
        const { data, error } = await db.rpc("merge_devices", { p_from: deviceId, p_to: toDeviceId });
        if (error) {
          if (copied.length) await bucket().remove(copied);
          fail("devices.merge", error);
        }
        const result = (data ?? {}) as { products?: number; triggers?: number; dropped_image_paths?: string[] };

        // 3) 옛 파일을 지운다. 같은 링크라 지워진 상품의 복사본도 지운다. 실패해도 저장함은 이미 옮겨졌다.
        const dropped = new Set(result.dropped_image_paths ?? []);
        const stale = [
          ...moves.map((m) => m.from),
          ...moves.filter((m) => dropped.has(m.from)).map((m) => m.to),
        ];
        if (stale.length) {
          const removed = await bucket().remove(stale);
          if (removed.error) console.error(`[repo] devices.merge.cleanup 실패 ${maskUuid(removed.error.message)}`);
        }
        return { products: result.products ?? 0, triggers: result.triggers ?? 0 };
      },
    },

    accounts: {
      async userOf(deviceId) {
        const { data, error } = await db
          .from("accounts")
          .select("user_id")
          .eq("device_id", deviceId)
          .maybeSingle<{ user_id: string }>();
        if (error) fail("accounts.userOf", error);
        return data?.user_id ?? null;
      },
      async deviceOf(_deviceId, userId) {
        if (!UUID_RE.test(userId)) return null;
        const { data, error } = await db
          .from("accounts")
          .select("device_id")
          .eq("user_id", userId)
          .maybeSingle<{ device_id: string }>();
        if (error) fail("accounts.deviceOf", error);
        return data?.device_id ?? null;
      },
      async bind(deviceId, userId, now = new Date()) {
        const inserted = await db
          .from("accounts")
          .upsert(
            { user_id: userId, device_id: deviceId, created_at: now.toISOString() },
            { onConflict: "user_id", ignoreDuplicates: true },
          );
        if (inserted.error) {
          // device_id unique: 이 기기는 이미 다른 계정의 저장함
          if (inserted.error.code === "23505") throw new AccountConflictError();
          fail("accounts.bind", inserted.error);
        }
        const { data, error } = await db
          .from("accounts")
          .select("device_id")
          .eq("user_id", userId)
          .maybeSingle<{ device_id: string }>();
        if (error) fail("accounts.bind.read", error);
        if (!data) fail("accounts.bind.read", { code: "missing", message: "계정 행이 없어요" });
        return data.device_id;
      },
    },

    products: {
      async list(deviceId) {
        const { data, error } = await db
          .from("products")
          .select(PRODUCT_COLUMNS)
          .eq("device_id", deviceId)
          .is("deleted_at", null)
          .order("created_at", { ascending: false })
          .returns<ProductRow[]>();
        if (error) fail("products.list", error);
        return (data ?? []).map(toProduct);
      },
      async get(deviceId, id) {
        if (!UUID_RE.test(id)) return null;
        const { data, error } = await db
          .from("products")
          .select(PRODUCT_COLUMNS)
          .eq("device_id", deviceId)
          .eq("id", id)
          .maybeSingle<ProductRow>();
        if (error) fail("products.get", error);
        return data ? toProduct(data) : null;
      },
      async findByUrl(deviceId, url) {
        const { data, error } = await db
          .from("products")
          .select(PRODUCT_COLUMNS)
          .eq("device_id", deviceId)
          .eq("url", url)
          .maybeSingle<ProductRow>();
        if (error) fail("products.findByUrl", error);
        return data ? toProduct(data) : null;
      },
      async insert(deviceId, input, now = new Date()) {
        const { data, error } = await db
          .from("products")
          .insert(toInsertRow(deviceId, input, now.toISOString()))
          .select(PRODUCT_COLUMNS)
          .single<ProductRow>();
        if (error?.code === "23505") throw new DuplicateUrlError();
        if (error) fail("products.insert", error);
        return toProduct(data!);
      },
      async update(deviceId, id, patch) {
        const values: Record<string, unknown> = {};
        if (patch.status !== undefined) values.status = patch.status;
        if (patch.discount !== undefined) {
          values.is_on_sale = patch.discount.isOnSale;
          values.sale_price = patch.discount.salePrice;
          values.discount_ends_at = patch.discount.endsAt;
          values.discount_fetched_at = patch.discount.fetchedAt;
        }
        if (patch.mustBuy !== undefined) values.must_buy = patch.mustBuy;
        if (patch.mustBuyNote !== undefined) values.must_buy_note = patch.mustBuyNote;
        if (patch.mustBuyAt !== undefined) values.must_buy_at = patch.mustBuyAt;
        // CARD-7: url·source를 한 번에 바꿔 products_url_check를 지킨다. 중복은 유일 인덱스(23505)가 막는다(patchOne)
        if (patch.link !== undefined) {
          values.url = patch.link.url;
          values.source = patch.link.source;
        }
        if (Object.keys(values).length === 0) return this.get(deviceId, id);
        return patchOne("products.update", deviceId, id, values);
      },
      async softDelete(deviceId, id, now = new Date()) {
        return patchOne("products.softDelete", deviceId, id, { deleted_at: now.toISOString() }, (q) =>
          q.is("deleted_at", null),
        );
      },
      async restore(deviceId, id) {
        return patchOne("products.restore", deviceId, id, { deleted_at: null }, (q) => q.not("deleted_at", "is", null));
      },
      async listTrash(deviceId) {
        const { data, error } = await db
          .from("products")
          .select(PRODUCT_COLUMNS)
          .eq("device_id", deviceId)
          .not("deleted_at", "is", null)
          .order("deleted_at", { ascending: false })
          .returns<ProductRow[]>();
        if (error) fail("products.listTrash", error);
        return (data ?? []).map(toProduct);
      },
      async countTrash(deviceId, expiredAtOrBeforeIso) {
        let q = db
          .from("products")
          .select("id", { count: "exact", head: true })
          .eq("device_id", deviceId)
          .not("deleted_at", "is", null);
        if (expiredAtOrBeforeIso !== undefined) q = q.gt("deleted_at", expiredAtOrBeforeIso);
        const { count, error } = await q;
        if (error) fail("products.countTrash", error);
        return count ?? 0;
      },
      async purge(deviceId, id) {
        if (!UUID_RE.test(id)) return null;
        const { data, error } = await db
          .from("products")
          .delete()
          .eq("device_id", deviceId)
          .eq("id", id)
          .not("deleted_at", "is", null)
          .select("image_path")
          .maybeSingle<{ image_path: string | null }>();
        if (error) fail("products.purge", error);
        return data ? { imagePath: data.image_path } : null;
      },
      async purgeTrash(deviceId, olderThanIso) {
        let q = db.from("products").delete().eq("device_id", deviceId).not("deleted_at", "is", null);
        if (olderThanIso !== undefined) q = q.lte("deleted_at", olderThanIso);
        const { data, error } = await q.select("image_path").returns<{ image_path: string | null }[]>();
        if (error) fail("products.purgeTrash", error);
        const rows = data ?? [];
        return {
          count: rows.length,
          imagePaths: rows.flatMap((r) => (r.image_path ? [r.image_path] : [])),
        };
      },
    },

    images: {
      async save(deviceId, webp) {
        const path = `${deviceId}/${randomUUID()}.webp`;
        const { error } = await bucket().upload(path, webp, { contentType: "image/webp", upsert: false });
        if (error) fail("images.save", { code: "storage", message: error.message });
        return path;
      },
      async read(deviceId, name) {
        if (!IMAGE_NAME_RE.test(name)) return null;
        const { data, error } = await bucket().download(`${deviceId}/${name}`);
        if (error || !data) return null; // 없는 파일 = 없음
        return new Uint8Array(await data.arrayBuffer());
      },
      async remove(deviceId, path) {
        if (!isOwnImagePath(deviceId, path)) return;
        const { error } = await bucket().remove([path]);
        if (error) console.error(`[repo] images.remove 실패 ${maskUuid(error.message)}`);
      },
    },

    analysis: {
      async record(deviceId, ok, at = new Date()) {
        const { error } = await db.from("analysis_log").insert({ device_id: deviceId, ok, at: at.toISOString() });
        if (error) fail("analysis.record", error);
      },
      async countSince(deviceId, sinceIso) {
        const { count, error } = await db
          .from("analysis_log")
          .select("id", { count: "exact", head: true })
          .eq("device_id", deviceId)
          .gte("at", sinceIso);
        if (error) fail("analysis.countSince", error);
        return count ?? 0;
      },
      async countGlobalSince(_deviceId, sinceIso) {
        const { count, error } = await db
          .from("analysis_log")
          .select("id", { count: "exact", head: true })
          .gte("at", sinceIso);
        if (error) fail("analysis.countGlobalSince", error);
        return count ?? 0;
      },
    },

    triggers: {
      async list(deviceId) {
        const { data, error } = await db
          .from("triggers")
          .select(TRIGGER_COLUMNS)
          .eq("device_id", deviceId)
          .order("event_date", { ascending: true })
          .order("created_at", { ascending: true })
          .returns<TriggerRow[]>();
        if (error) fail("triggers.list", error);
        return (data ?? []).map(toTrigger);
      },
      async insert(deviceId, input, now = new Date()) {
        const { data, error } = await db
          .from("triggers")
          .insert({
            device_id: deviceId,
            text: input.text,
            title: input.title,
            event_date: input.date,
            notify_on: input.notifyOn,
            interpretation: input.interpretation ?? null,
            created_at: now.toISOString(),
          })
          .select(TRIGGER_COLUMNS)
          .single<TriggerRow>();
        if (error) fail("triggers.insert", error);
        return toTrigger(data!);
      },
      async setDismissed(deviceId, id, dismissed) {
        if (!UUID_RE.test(id)) return null;
        const { data, error } = await db
          .from("triggers")
          .update({ dismissed })
          .eq("device_id", deviceId)
          .eq("id", id)
          .select(TRIGGER_COLUMNS)
          .maybeSingle<TriggerRow>();
        if (error) fail("triggers.setDismissed", error);
        return data ? toTrigger(data) : null;
      },
      async setDate(deviceId, id, date, notifyOn) {
        if (!UUID_RE.test(id)) return null;
        const { data, error } = await db
          .from("triggers")
          .update({ event_date: date, notify_on: notifyOn })
          .eq("device_id", deviceId)
          .eq("id", id)
          .select(TRIGGER_COLUMNS)
          .maybeSingle<TriggerRow>();
        if (error) fail("triggers.setDate", error);
        return data ? toTrigger(data) : null;
      },
      async remove(deviceId, id) {
        if (!UUID_RE.test(id)) return false;
        const { data, error } = await db
          .from("triggers")
          .delete()
          .eq("device_id", deviceId)
          .eq("id", id)
          .select("id")
          .maybeSingle<{ id: string }>();
        if (error) fail("triggers.remove", error);
        return data !== null;
      },
    },

    events: {
      async record(deviceId, event, at = new Date()) {
        const dedupeKey = ONCE_PER_DEVICE[event.name] ?? null;
        const { error } = await db.from("events").upsert(
          { device_id: deviceId, name: event.name, props: event.props, dedupe_key: dedupeKey, occurred_at: at.toISOString() },
          // dedupe_key가 null이면 unique에 걸리지 않아 항상 들어간다(Postgres: null끼리는 같지 않다)
          { onConflict: "device_id,dedupe_key", ignoreDuplicates: true },
        );
        if (error) fail("events.record", error);
      },
      async list(deviceId) {
        const { data, error } = await db
          .from("events")
          .select("name, props, dedupe_key, occurred_at")
          .eq("device_id", deviceId)
          .order("occurred_at", { ascending: true })
          .order("id", { ascending: true })
          .returns<{ name: string; props: Record<string, unknown>; dedupe_key: string | null; occurred_at: string }[]>();
        if (error) fail("events.list", error);
        return (data ?? []).map(
          (r): StoredEvent =>
            StoredEventSchema.parse({
              name: r.name,
              props: r.props,
              dedupeKey: r.dedupe_key,
              occurredAt: new Date(r.occurred_at).toISOString(),
            }),
        );
      },
    },

    dismissals: {
      async listKeys(deviceId) {
        const { data, error } = await db
          .from("alert_dismissals")
          .select("alert_key")
          .eq("device_id", deviceId)
          .returns<{ alert_key: string }[]>();
        if (error) fail("dismissals.listKeys", error);
        return (data ?? []).map((r) => r.alert_key);
      },
      async add(deviceId, key, now = new Date()) {
        const { error } = await db
          .from("alert_dismissals")
          .upsert(
            { device_id: deviceId, alert_key: key, dismissed_at: now.toISOString() },
            { onConflict: "device_id,alert_key", ignoreDuplicates: true },
          );
        if (error) fail("dismissals.add", error);
      },
    },

    emailAlerts: {
      async isOn(deviceId) {
        const { data, error } = await db
          .from("accounts")
          .select("email_alerts_at")
          .eq("device_id", deviceId)
          .maybeSingle<{ email_alerts_at: string | null }>();
        if (error) fail("emailAlerts.isOn", error);
        return data ? data.email_alerts_at !== null : null;
      },
      async set(deviceId, on, now = new Date()) {
        // 지금 상태가 반대일 때만 바꾼다: 켠 시각을 덮어쓰지 않고, 끄기를 두 번 세지 않는다
        const q = db
          .from("accounts")
          .update({ email_alerts_at: on ? now.toISOString() : null })
          .eq("device_id", deviceId);
        const { data, error } = await (on ? q.is("email_alerts_at", null) : q.not("email_alerts_at", "is", null))
          .select("device_id")
          .maybeSingle<{ device_id: string }>();
        if (error) fail("emailAlerts.set", error);
        return data !== null;
      },
      async sends(deviceId) {
        const { data, error } = await db
          .from("email_sends")
          .select("product_id, kind, created_at")
          .eq("device_id", deviceId)
          .order("created_at", { ascending: false })
          .returns<{ product_id: string; kind: string; created_at: string }[]>();
        if (error) fail("emailAlerts.sends", error);
        return (data ?? []).map((r) => ({
          productId: r.product_id,
          kind: EmailAlertKindSchema.parse(r.kind),
          at: new Date(r.created_at).toISOString(),
        }));
      },
      async claim(deviceId, productId, kind, now = new Date()) {
        if (!UUID_RE.test(productId)) return null;
        const { data, error } = await db
          .from("email_sends")
          .upsert(
            { device_id: deviceId, product_id: productId, kind, created_at: now.toISOString() },
            { onConflict: "product_id,kind", ignoreDuplicates: true },
          )
          .select("id")
          .maybeSingle<{ id: string }>();
        // 23503: 고르는 사이에 상품이 영구 삭제됐다
        if (error?.code === "23503") return null;
        if (error) fail("emailAlerts.claim", error);
        return data?.id ?? null;
      },
      async markSent(deviceId, sendId, now = new Date()) {
        const { error } = await db
          .from("email_sends")
          .update({ sent_at: now.toISOString() })
          .eq("device_id", deviceId)
          .eq("id", sendId);
        if (error) fail("emailAlerts.markSent", error);
      },
      async release(deviceId, sendId) {
        const { error } = await db
          .from("email_sends")
          .delete()
          .eq("device_id", deviceId)
          .eq("id", sendId)
          .is("sent_at", null);
        if (error) fail("emailAlerts.release", error);
      },
      async recipients() {
        // Supabase는 한 번에 1,000행까지만 준다
        const page = 1000;
        const out: EmailRecipient[] = [];
        for (let from = 0; ; from += page) {
          const { data, error } = await db
            .from("accounts")
            .select("user_id, device_id, email_alerts_token")
            .not("email_alerts_at", "is", null)
            .order("user_id", { ascending: true })
            .range(from, from + page - 1)
            .returns<{ user_id: string; device_id: string; email_alerts_token: string }[]>();
          if (error) fail("emailAlerts.recipients", error);
          const rows = data ?? [];
          out.push(...rows.map((r) => ({ userId: r.user_id, deviceId: r.device_id, offToken: r.email_alerts_token })));
          if (rows.length < page) return out;
        }
      },
      async findSend(sendId) {
        if (!UUID_RE.test(sendId)) return null;
        const { data, error } = await db
          .from("email_sends")
          .select("id, device_id, product_id, kind")
          .eq("id", sendId)
          .maybeSingle<{ id: string; device_id: string; product_id: string; kind: string }>();
        if (error) fail("emailAlerts.findSend", error);
        if (!data) return null;
        return { id: data.id, deviceId: data.device_id, productId: data.product_id, kind: EmailAlertKindSchema.parse(data.kind) };
      },
      async offByToken(token) {
        if (!UUID_RE.test(token)) return null;
        const { data, error } = await db
          .from("accounts")
          .update({ email_alerts_at: null })
          .eq("email_alerts_token", token)
          .not("email_alerts_at", "is", null)
          .select("device_id")
          .maybeSingle<{ device_id: string }>();
        if (error) fail("emailAlerts.offByToken", error);
        return data?.device_id ?? null;
      },
    },
  };
}
