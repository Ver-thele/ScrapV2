import type { Trigger } from "@/domain/alert";
import type { Device, DeviceCode } from "@/domain/device";
import type { EmailAlertKind } from "@/domain/emailAlert";
import type { StoredEvent, UsageEvent } from "@/domain/event";
import type { Category, Discount, ExtractedProduct, Product, ProductSource, ProductStatus } from "@/domain/product";

/**
 * 저장소 인터페이스. 메모리 구현과 Supabase 구현이 같은 계약을 따른다(tests/repo/*.contract.test.ts).
 * 모든 함수는 deviceId를 첫 인자로 받는다. 다른 기기의 리소스는 없는 것(null)으로 다룬다.
 */
export interface DeviceRepo {
  /** 행이 없으면 만들고, last_seen_at은 마지막 갱신에서 하루가 지났을 때만 갱신한다. */
  ensure(deviceId: DeviceCode, now?: Date): Promise<void>;
  exists(deviceId: DeviceCode): Promise<boolean>;
  get(deviceId: DeviceCode): Promise<Device | null>;
  /** §4.1 계정 저장함으로 합쳐진 기기면 그 기기 코드. 아니면 null. */
  mergedInto(deviceId: DeviceCode): Promise<DeviceCode | null>;
  /**
   * §4.1 deviceId(옮길 기기)의 상품·일정·확인한 알림을 toDeviceId로 옮기고, deviceId가 toDeviceId를 가리키게 한다.
   * 같은 링크 상품은 toDeviceId 것을 남긴다. 스크린샷 썸네일 파일도 옮긴다. 분석 횟수 기록은 옮기지 않는다.
   */
  merge(deviceId: DeviceCode, toDeviceId: DeviceCode): Promise<MergeResult>;
}

export type MergeResult = { products: number; triggers: number };

/** §4.1 계정(Supabase Auth 사용자) ↔ 저장함 기기. 이메일·비밀번호는 여기 없다. */
export interface AccountRepo {
  /** 이 기기가 어떤 계정의 저장함이면 그 계정 id. */
  userOf(deviceId: DeviceCode): Promise<string | null>;
  /** 계정의 저장함 기기. 아직 없으면 null. deviceId는 규칙(첫 인자)을 지키려고 받을 뿐 거르지 않는다. */
  deviceOf(deviceId: DeviceCode, userId: string): Promise<DeviceCode | null>;
  /**
   * 기기를 계정의 저장함으로 묶는다. 계정에 이미 저장함이 있으면 바꾸지 않고 그 기기를 돌려준다(먼저 묶인 쪽이 이긴다).
   * 이 기기가 다른 계정의 저장함이면 AccountConflictError.
   */
  bind(deviceId: DeviceCode, userId: string, now?: Date): Promise<DeviceCode>;
}

/** 이 기기는 이미 다른 계정의 저장함이다. */
export class AccountConflictError extends Error {
  constructor() {
    super("이 저장함은 이미 다른 계정에 연결돼 있어요.");
    this.name = "AccountConflictError";
  }
}

/** 저장할 상품: 분석 결과에서 카테고리가 정해진 것. */
export type NewProduct = Omit<ExtractedProduct, "category"> & { category: Category };

/** 바꿀 수 있는 필드. 무조건 살 것(MB-1)은 켜고 끄는 값·메모·켠 시각을 서비스가 정해서 넘긴다. */
export type ProductUpdate = Partial<{
  status: ProductStatus;
  discount: Discount;
  mustBuy: boolean;
  mustBuyNote: string | null;
  mustBuyAt: string | null;
  /**
   * CARD-7: 링크와 출처를 함께 바꾼다(스크린샷 상품 → 링크 상품). 스키마 규칙 (source = 'screenshot') = (url is null)을
   * 지키려고 출처는 screenshot이 될 수 없다. 같은 기기의 다른 상품(휴지통 포함)이 쓰는 링크면 DuplicateUrlError.
   */
  link: { url: string; source: Exclude<ProductSource, "screenshot"> };
}>;

export interface ProductRepo {
  /** 휴지통을 뺀 상품, 최신순. */
  list(deviceId: DeviceCode): Promise<Product[]>;
  /** 휴지통 상품도 돌려준다(deletedAt으로 구분). */
  get(deviceId: DeviceCode, id: string): Promise<Product | null>;
  /** 같은 링크의 상품. 휴지통 상품도 돌려준다(TR-5). */
  findByUrl(deviceId: DeviceCode, url: string): Promise<Product | null>;
  /** 같은 기기에 같은 링크가 있으면 DuplicateUrlError. */
  insert(deviceId: DeviceCode, input: NewProduct, now?: Date): Promise<Product>;
  update(deviceId: DeviceCode, id: string, patch: ProductUpdate, now?: Date): Promise<Product | null>;
  /** 휴지통으로(deleted_at = now). 없거나 이미 휴지통이면 null. */
  softDelete(deviceId: DeviceCode, id: string, now?: Date): Promise<Product | null>;
  /** 휴지통에서 꺼낸다. 없거나 휴지통이 아니면 null. */
  restore(deviceId: DeviceCode, id: string, now?: Date): Promise<Product | null>;
  /** 휴지통 상품만, 최근 삭제 순(TR-3). */
  listTrash(deviceId: DeviceCode): Promise<Product[]>;
  /**
   * 휴지통 상품 개수. expiredAtOrBeforeIso가 있으면 그 시각 이전(같은 시각 포함)에 삭제된 것은 세지 않는다
   * (TR-4: 정리가 응답 뒤로 미뤄져도 만료 상품은 휴지통 개수에 넣지 않는다. purgeTrash와 경계가 같다).
   */
  countTrash(deviceId: DeviceCode, expiredAtOrBeforeIso?: string): Promise<number>;
  /**
   * 휴지통에 있는 상품 한 개를 영구 삭제한다. 저장함 상품·없는 상품·이상한 id는 null(지우지 않는다).
   * imagePath = 지운 상품의 Storage 썸네일 경로(기기 코드가 들어 있어 서버 안에서만 쓴다). 파일은 호출한 쪽이 지운다.
   */
  purge(deviceId: DeviceCode, id: string): Promise<{ imagePath: string | null } | null>;
  /**
   * 이 기기의 휴지통을 영구 삭제한다. olderThanIso가 있으면 그 시각 이전(같은 시각 포함)에 삭제된 것만(TR-4),
   * 없으면 전부(TR-3 비우기). 저장함 상품은 건드리지 않는다. imagePaths = 지운 상품들의 썸네일 경로.
   */
  purgeTrash(deviceId: DeviceCode, olderThanIso?: string): Promise<{ count: number; imagePaths: string[] }>;
}

/** 스크린샷 썸네일(Storage 버킷 thumbnails, 경로 <device_id>/<uuid>.webp). */
export interface ImageRepo {
  /** WEBP를 저장하고 Storage 경로를 돌려준다. */
  save(deviceId: DeviceCode, webp: Uint8Array): Promise<string>;
  /** name = <uuid>.webp. 이 기기 폴더에 없으면 null. */
  read(deviceId: DeviceCode, name: string): Promise<Uint8Array | null>;
  /** 이 기기 폴더의 경로만 지운다. 실패해도 던지지 않는다. */
  remove(deviceId: DeviceCode, path: string): Promise<void>;
}

/** 분석 횟수 제한(SPEC §6). */
export interface AnalysisLogRepo {
  record(deviceId: DeviceCode, ok: boolean, at?: Date): Promise<void>;
  countSince(deviceId: DeviceCode, sinceIso: string): Promise<number>;
  /** 모든 기기 합계. deviceId는 규칙(첫 인자)을 지키려고 받을 뿐 거르지 않는다. */
  countGlobalSince(deviceId: DeviceCode, sinceIso: string): Promise<number>;
}

/** 저장할 일정(SCH). 날짜 해석·검사는 서비스가 끝낸 뒤 넘긴다. */
export type NewTrigger = Pick<Trigger, "text" | "title" | "date" | "notifyOn" | "interpretation">;

/** 일정(triggers 테이블). */
export interface TriggerRepo {
  /** 이 기기의 일정 전부, 날짜순(같은 날은 만든 순). */
  list(deviceId: DeviceCode): Promise<Trigger[]>;
  insert(deviceId: DeviceCode, input: NewTrigger, now?: Date): Promise<Trigger>;
  /** 없거나 다른 기기 것이면 null. */
  setDismissed(deviceId: DeviceCode, id: string, dismissed: boolean): Promise<Trigger | null>;
  /** SCH-5 날짜 고치기. 없거나 다른 기기 것이면 null. */
  setDate(deviceId: DeviceCode, id: string, date: string, notifyOn: string): Promise<Trigger | null>;
  /** 지웠으면 true. 없거나 다른 기기 것이면 false. */
  remove(deviceId: DeviceCode, id: string): Promise<boolean>;
}

/** 확인한 알림(alert_dismissals, MB-4). */
export interface AlertDismissalRepo {
  listKeys(deviceId: DeviceCode): Promise<string[]>;
  /** 이미 있으면 그대로 둔다. */
  add(deviceId: DeviceCode, key: string, now?: Date): Promise<void>;
}

/**
 * 사용 지표(events, SPEC §8.12). 지우거나 옮기지 않는 기록이다(영구 삭제·계정 합치기와 무관).
 * guest_started·signed_up은 dedupe_key(ONCE_PER_DEVICE)로 기기마다 한 번만 남는다.
 */
export interface EventRepo {
  record(deviceId: DeviceCode, event: UsageEvent, at?: Date): Promise<void>;
  /** 이 기기의 이벤트, 오래된 순. */
  list(deviceId: DeviceCode): Promise<StoredEvent[]>;
}

/** MAIL-6 알림을 켠 계정 하나. 이메일 주소는 여기 없다(AuthGateway.getEmail로 그때그때 읽는다). */
export type EmailRecipient = { deviceId: DeviceCode; userId: string; offToken: string };
/** email_sends 행 하나 = 상품 하나에 보낸(보내는 중인) 알림 하나. */
export type EmailSend = { id: string; deviceId: DeviceCode; productId: string; kind: EmailAlertKind };

/**
 * 이메일 알림(accounts.email_alerts_*, email_sends, SPEC §8.13).
 * recipients·findSend·offByToken은 예약 실행과 메일 링크에서 부른다. 그때는 요청한 기기가 없어서 deviceId를 받지 않는다
 * (첫 인자 규칙의 예외). 번호와 토큰은 추측할 수 없는 uuid다.
 */
export interface EmailAlertRepo {
  /** 이 기기가 계정 저장함이면 알림이 켜져 있는지, 계정이 아니면 null. */
  isOn(deviceId: DeviceCode): Promise<boolean | null>;
  /** 켜거나 끈다. 바뀌었으면 true, 이미 그 상태거나 계정이 아니면 false. */
  set(deviceId: DeviceCode, on: boolean, now?: Date): Promise<boolean>;
  /** 이 기기에 이미 보냈거나 보내는 중인 알림. at = 자리를 잡은 시각. */
  sends(deviceId: DeviceCode): Promise<(Pick<EmailSend, "productId" | "kind"> & { at: string })[]>;
  /** 보내기 전에 자리를 잡는다. 같은 상품·종류가 이미 있으면 null(보내지 않는다). */
  claim(deviceId: DeviceCode, productId: string, kind: EmailAlertKind, now?: Date): Promise<string | null>;
  markSent(deviceId: DeviceCode, sendId: string, now?: Date): Promise<void>;
  /** 확실히 못 보냈을 때 자리를 비운다(다음 실행에서 다시 보낸다). 이미 보낸 것은 지우지 않는다. */
  release(deviceId: DeviceCode, sendId: string): Promise<void>;
  /** 알림을 켠 계정 전부. */
  recipients(): Promise<EmailRecipient[]>;
  findSend(sendId: string): Promise<EmailSend | null>;
  /** MAIL-8 메일의 끄기 링크. 켜져 있던 알림을 껐으면 그 계정의 기기, 이미 꺼졌거나 모르는 토큰이면 null. */
  offByToken(token: string): Promise<DeviceCode | null>;
}

export interface Repo {
  devices: DeviceRepo;
  accounts: AccountRepo;
  products: ProductRepo;
  images: ImageRepo;
  analysis: AnalysisLogRepo;
  triggers: TriggerRepo;
  dismissals: AlertDismissalRepo;
  events: EventRepo;
  emailAlerts: EmailAlertRepo;
}

/** last_seen_at 갱신 간격(SPEC §4 "하루 한 번이면 충분"). */
export const LAST_SEEN_INTERVAL_MS = 24 * 60 * 60 * 1000;

/** 화면이 썸네일을 받는 경로(SPEC §5). */
export const IMAGE_ROUTE_PREFIX = "/api/images/";
export const IMAGE_NAME_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.webp$/;
export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Storage 경로(<device_id>/<name>) → 화면용 주소. 기기 코드는 빼고 파일 이름만 쓴다. */
export function imageRouteFor(path: string): string {
  return IMAGE_ROUTE_PREFIX + path.slice(path.lastIndexOf("/") + 1);
}

/** 이 기기 폴더 안의 올바른 썸네일 경로인지. */
export function isOwnImagePath(deviceId: DeviceCode, path: string): boolean {
  const prefix = `${deviceId}/`;
  return path.startsWith(prefix) && IMAGE_NAME_RE.test(path.slice(prefix.length));
}

/** 저장소 오류. 사용자에게 보여 줄 문장만 담고 내부 정보(기기 코드·키)는 담지 않는다. */
export class RepoError extends Error {
  constructor(message = "잠시 후 다시 시도해 주세요.") {
    super(message);
    this.name = "RepoError";
  }
}

/** 같은 기기에 같은 링크가 이미 있다(unique(device_id, url)). */
export class DuplicateUrlError extends Error {
  constructor() {
    super("이미 담은 상품이에요.");
    this.name = "DuplicateUrlError";
  }
}
