/**
 * 사용 지표 이벤트(SPEC §8.12 LOG, events 테이블). 이름·props의 정본.
 * props에는 상품 링크·이메일·기기 코드를 넣지 않는다(LOG-8).
 */
import { z } from "zod";
import { EmailAlertKindSchema, EmailOffFromSchema } from "./emailAlert";

/** LOG-8 POST /api/events 본문의 최대 크기(바이트). */
export const EVENT_BODY_MAX_BYTES = 2048;

/** LOG-4 어디로 담았는지: /api/products(UA로 web·app) · /share · /api/ingest(아이폰 단축어). */
export const SaveChannelSchema = z.enum(["web", "app", "share", "ios"]);
export type SaveChannel = z.infer<typeof SaveChannelSchema>;

/** LOG-5 판매 페이지를 연 곳: 사진 · 브랜드·이름·가격 · ⋯ 메뉴의 '쇼핑몰에서 보기'. */
export const ShopOpenedFromSchema = z.enum(["photo", "info", "menu"]);

/** LOG-6 상품 카드 버튼. */
export const CardActionSchema = z.enum([
  "purchased",
  "dropped",
  "undo",
  "must_buy_on",
  "must_buy_off",
  "menu",
  "refresh",
  "set_end",
  "set_link",
  "delete",
]);
export type CardAction = z.infer<typeof CardActionSchema>;

/** LOG-5·6 클라이언트가 보내는 이벤트(POST /api/events). 이 밖의 이름은 400. */
export const ClientEventSchema = z.discriminatedUnion("name", [
  z.strictObject({ name: z.literal("shop_opened"), props: z.strictObject({ from: ShopOpenedFromSchema }) }),
  z.strictObject({ name: z.literal("card_action"), props: z.strictObject({ action: CardActionSchema }) }),
]);
export type ClientEvent = z.infer<typeof ClientEventSchema>;

/** LOG-10·11 어떤 상품의 어떤 알림인지. 상품 번호만 남긴다(링크·이름은 넣지 않는다). */
const EmailAlertPropsSchema = z.strictObject({ productId: z.uuid(), kind: EmailAlertKindSchema });

/** LOG-2~4·10~12 서버가 기록하는 이벤트. */
export const ServerEventSchema = z.discriminatedUnion("name", [
  z.strictObject({ name: z.literal("guest_started"), props: z.strictObject({}) }),
  z.strictObject({ name: z.literal("signed_up"), props: z.strictObject({}) }),
  z.strictObject({
    name: z.literal("product_saved"),
    props: z.strictObject({
      channel: SaveChannelSchema,
      kind: z.enum(["link", "screenshot"]),
      restored: z.boolean(),
    }),
  }),
  z.strictObject({ name: z.literal("email_sent"), props: EmailAlertPropsSchema }),
  z.strictObject({ name: z.literal("email_clicked"), props: EmailAlertPropsSchema }),
  z.strictObject({ name: z.literal("email_unsubscribed"), props: z.strictObject({ from: EmailOffFromSchema }) }),
]);
export type ServerEvent = z.infer<typeof ServerEventSchema>;

/** 기록할 수 있는 이벤트 전부. */
export type UsageEvent = ClientEvent | ServerEvent;
export type EventName = UsageEvent["name"];

/** 한 번만 셀 이벤트의 dedupe_key(LOG-2·3). unique(device_id, dedupe_key). */
export const ONCE_PER_DEVICE: Partial<Record<EventName, string>> = {
  guest_started: "guest_started",
  signed_up: "signed_up",
};

/** 저장된 이벤트(events 행). 지난 기록 채우기(props.backfill)도 있어 props는 넓게 읽는다. */
export const StoredEventSchema = z.object({
  name: z.string(),
  props: z.record(z.string(), z.unknown()),
  dedupeKey: z.string().nullable(),
  occurredAt: z.string(),
});
export type StoredEvent = z.infer<typeof StoredEventSchema>;
