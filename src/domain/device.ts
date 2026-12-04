import { z } from "zod";

/** 기기 코드 = sid 쿠키 값 = devices.id (SPEC §4). */
export const DeviceCodeSchema = z.uuid();
export type DeviceCode = z.infer<typeof DeviceCodeSchema>;

export const DeviceSchema = z.object({
  id: DeviceCodeSchema,
  createdAt: z.iso.datetime(),
  lastSeenAt: z.iso.datetime(),
});
export type Device = z.infer<typeof DeviceSchema>;

export const ExtractorModeSchema = z.enum(["real", "mock"]);
export type ExtractorMode = z.infer<typeof ExtractorModeSchema>;

/** GET /api/me 응답 (SPEC §9). */
export const MeResponseSchema = z.object({
  code: DeviceCodeSchema,
  mode: ExtractorModeSchema,
});
export type MeResponse = z.infer<typeof MeResponseSchema>;

/** POST /api/link 요청 (SPEC §9). 응답은 {ok: true}이고 sid 쿠키가 바뀐다. */
export const LinkRequestSchema = z.object({ code: z.string() });
export type LinkRequest = z.infer<typeof LinkRequestSchema>;
