import { z } from "zod";
import { AddProductResponseSchema } from "./product";

/**
 * SPEC §14 NAT-3 안드로이드 앱 브리지 규약(정본). 앱의 BridgeHandler(Kotlin)가 같은 모양을 지킨다.
 * 웹과 앱은 따로 배포되므로 하위 호환만 허용한다: 필드·메서드는 더하기만 하고, 깨지는 변경이면 BRIDGE_VERSION을 올린다.
 */
export const BRIDGE_VERSION = 1;

export const PermissionKindSchema = z.enum(["media", "usage", "notifications"]);
export type PermissionKind = z.infer<typeof PermissionKindSchema>;

/** media: granted = 사진 전체 접근, partial = '일부만 허용'(새 스크린샷을 못 본다), denied */
export const PermissionsSchema = z.object({
  media: z.enum(["granted", "partial", "denied"]),
  usage: z.boolean(),
  notifications: z.boolean(),
});
export type Permissions = z.infer<typeof PermissionsSchema>;

/** SHOT-4: ask = 올리기 전에 알림으로 묻기(기본), auto = 바로 올리기 */
export const WatchModeSchema = z.enum(["ask", "auto"]);
export type WatchMode = z.infer<typeof WatchModeSchema>;

export const WatchSettingsSchema = z.object({
  enabled: z.boolean(),
  mode: WatchModeSchema,
  packages: z.array(z.string().min(1).max(255)).max(300),
});
export type WatchSettings = z.infer<typeof WatchSettingsSchema>;

export const InstalledAppSchema = z.object({
  packageName: z.string(),
  label: z.string(),
  shopping: z.boolean(),
  /** data:image/png;base64,… 또는 null */
  icon: z.string().nullable(),
});
export type InstalledApp = z.infer<typeof InstalledAppSchema>;

export const NativeInfoSchema = z.object({
  platform: z.literal("android"),
  appVersion: z.string(),
  bridgeVersion: z.number().int(),
});
export type NativeInfo = z.infer<typeof NativeInfoSchema>;

/** 앱이 모르는 메서드에 답하는 문장(앱 BridgeRouter.UNSUPPORTED와 같다) */
export const NATIVE_UNSUPPORTED = "지원하지 않는 기능이에요. 앱을 업데이트해 주세요.";

/** PAGE-6 addLink 결과: added면 POST /api/products 응답 그대로, failed면 보여 줄 문장 */
export const AddLinkResultSchema = z.discriminatedUnion("status", [
  z.object({ status: z.literal("added"), response: AddProductResponseSchema }),
  z.object({ status: z.literal("failed"), message: z.string().min(1) }),
]);
export type AddLinkResult = z.infer<typeof AddLinkResultSchema>;

const empty = z.object({});

/** 메서드 → 요청 params·응답 result 스키마 */
export const nativeMethods = {
  getInfo: { params: empty, result: NativeInfoSchema },
  getPermissions: { params: empty, result: PermissionsSchema },
  /** media·notifications는 시스템 권한 창, usage는 설정 화면을 연다(돌아온 뒤 다시 읽는다) */
  requestPermission: { params: z.object({ kind: PermissionKindSchema }), result: PermissionsSchema },
  getWatchSettings: { params: empty, result: WatchSettingsSchema },
  setWatchSettings: { params: WatchSettingsSchema, result: WatchSettingsSchema },
  listApps: { params: empty, result: z.object({ apps: z.array(InstalledAppSchema) }) },
  /** PAGE-6: 서버가 needs_page로 답한 링크를 앱이 기기에서 읽어 담는다(http(s)만) */
  addLink: { params: z.object({ url: z.string().max(2000) }), result: AddLinkResultSchema },
} as const;
export type NativeMethod = keyof typeof nativeMethods;
export type NativeParams<M extends NativeMethod> = z.input<(typeof nativeMethods)[M]["params"]>;
export type NativeResult<M extends NativeMethod> = z.infer<(typeof nativeMethods)[M]["result"]>;

export const NativeRequestSchema = z.object({ id: z.string(), method: z.string(), params: z.unknown() });

export const NativeResponseSchema = z.discriminatedUnion("ok", [
  z.object({ id: z.string(), ok: z.literal(true), result: z.unknown() }),
  z.object({ id: z.string(), ok: z.literal(false), error: z.string() }),
]);
export type NativeResponse = z.infer<typeof NativeResponseSchema>;
