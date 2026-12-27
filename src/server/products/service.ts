import type { DeviceCode } from "@/domain/device";
import type { SaveChannel } from "@/domain/event";
import type { Discount, PageDigest, Product, ProductNotice, ProductStatus } from "@/domain/product";
import { endOfDayKst, isYmd, startOfDayKst, todayKst } from "@/lib/kst";
import { isTrashExpired, trashCutoffIso } from "@/lib/trash";
import { classify } from "@/server/extractor/classifier";
import { IMAGE_TYPES, MAX_IMAGE_BYTES } from "@/server/extractor/llm";
import { unsupportedSiteMessage } from "@/server/extractor/pageFetch";
import { sourceOfUrl } from "@/server/extractor/source";
import type { Extractor, ScreenshotInput } from "@/server/extractor/types";
import { DuplicateUrlError, type NewProduct, type Repo } from "@/server/repo/types";

/**
 * 상품 담기·결정·할인 관리(SPEC §6, §8.2, §9). 라우트는 이 서비스만 부르고, 저장소는 repo로만 닿는다.
 * 모든 함수는 deviceId를 첫 인자로 받는다. 다른 기기·휴지통 상품은 NotFoundError(404).
 */

export const LIMIT_MESSAGE = "오늘 분석 횟수를 다 썼어요. 내일 다시 시도해 주세요.";
export const SCREENSHOT_REFRESH_MESSAGE = "링크로 담은 상품만 할인을 다시 확인할 수 있어요";
/** CARD-7 링크 넣기·바꾸기에서 같은 기기의 다른 상품이 이미 쓰는 링크일 때. */
export const LINK_TAKEN_MESSAGE = "이미 저장함에 있는 링크예요.";
export const LINK_IN_TRASH_MESSAGE = "휴지통에 있는 상품의 링크예요. 휴지통에서 지우고 다시 넣어 주세요.";

/** 사용자가 고칠 수 있는 입력 문제(400). 문장은 그대로 화면에 보인다. */
export class UserInputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UserInputError";
  }
}
/**
 * EXT-1 쇼핑몰(쿠팡·네이버 쇼핑) 링크만 왔을 때. 문장은 웹과 같고, 안드로이드 앱에는 code needs_page로
 * "기기에서 읽어 page와 함께 다시 보내기" 신호가 된다(SPEC §14 PAGE-1). 분석 횟수를 쓰지 않는다.
 */
export class NeedsPageError extends UserInputError {
  readonly code = "needs_page" as const;
  constructor(message: string) {
    super(message);
    this.name = "NeedsPageError";
  }
}
export class NotFoundError extends Error {
  constructor(message = "상품을 찾을 수 없어요.") {
    super(message);
    this.name = "NotFoundError";
  }
}
export class LimitExceededError extends Error {
  constructor() {
    super(LIMIT_MESSAGE);
    this.name = "LimitExceededError";
  }
}

export interface ProductServiceDeps {
  repo: Repo;
  /** 요청마다 분석기를 만든다. saveImage는 이 기기 폴더에 썸네일을 저장하고 Storage 경로를 돌려준다. */
  makeExtractor: (deviceId: DeviceCode, saveImage: (webp: Uint8Array) => Promise<string>) => Extractor;
  limits: { perDevice: number; global: number };
  now?: () => Date;
  /**
   * 응답을 보낸 뒤에 할 일을 맡긴다(앱에서는 next/server의 after). 지연 정리(TR-4)를 응답 경로 밖으로 뺀다.
   * 없으면 기다리지 않고 바로 실행한다.
   */
  defer?: (task: () => Promise<void>) => void;
  /** LOG-4 이 요청이 담는 경로(사용 지표). 없으면 web. */
  channel?: SaveChannel;
  /** LOG-7 사용 지표 기록을 응답 뒤로 미룬다(앱에서는 after). 휴지통 정리(defer)와 따로 둔다. 없으면 기다리지 않고 바로 실행한다. */
  deferEvents?: (task: () => Promise<void>) => void;
}

export type AddResult = { product: Product; notice?: ProductNotice };

export interface ProductService {
  /** 휴지통을 뺀 상품. 30일 지난 휴지통 상품의 지연 정리(TR-4)는 응답 뒤로 미룬다. */
  list(deviceId: DeviceCode): Promise<Product[]>;
  /** page가 있으면(안드로이드 앱이 기기에서 읽은 페이지, SPEC §14) 서버가 가져오지 않고 그 HTML로 분석한다. */
  addFromLink(deviceId: DeviceCode, rawUrl: string, page?: PageDigest): Promise<AddResult>;
  addFromScreenshot(deviceId: DeviceCode, input: ScreenshotInput): Promise<AddResult>;
  setStatus(deviceId: DeviceCode, id: string, status: ProductStatus): Promise<Product>;
  refreshDiscount(deviceId: DeviceCode, id: string): Promise<Product>;
  setDiscountEnd(deviceId: DeviceCode, id: string, endsOn: string | null): Promise<Product>;
  /** MB-1. 켜면 켠 시각을 남기고, 끄면 지운다. 메모 기능은 없다(예전 메모는 지운다). */
  setMustBuy(deviceId: DeviceCode, id: string, on: boolean): Promise<Product>;
  /**
   * CARD-7 링크 넣기·바꾸기. 분석하지 않는다(이름·가격·할인은 그대로, 횟수 안 씀). 출처는 주소로 정하므로
   * 스크린샷 상품은 링크 상품이 된다. 같은 기기의 다른 상품(휴지통 포함)이 쓰는 링크면 안내 문장으로 막는다.
   */
  setLink(deviceId: DeviceCode, id: string, rawUrl: string): Promise<Product>;
  /** TR-1 */
  moveToTrash(deviceId: DeviceCode, id: string): Promise<Product>;
  /** TR-3: 최근 삭제 순. 30일 지난 상품은 정리 전이라도 빼고, 정리는 응답 뒤로 미룬다(TR-4). */
  listTrash(deviceId: DeviceCode): Promise<Product[]>;
  /** 30일 지난 상품은 세지 않는다. 정리는 응답 뒤로 미룬다(TR-4). */
  trashCount(deviceId: DeviceCode): Promise<number>;
  /** 저장함 화면용: 상품 목록과 휴지통 개수(SAV-3, 만료 제외)를 함께 돌려준다. 지연 정리는 응답 뒤에 한 번 한다. */
  overview(deviceId: DeviceCode): Promise<{ products: Product[]; trashCount: number }>;
  /** TR-1 되돌리기·TR-3 복원. 휴지통에 없으면 NotFoundError. */
  restoreFromTrash(deviceId: DeviceCode, id: string): Promise<Product>;
  /** TR-3 영구 삭제(Storage 썸네일 포함). 휴지통에 없으면 NotFoundError. */
  deleteForever(deviceId: DeviceCode, id: string): Promise<void>;
  /** TR-3 휴지통 비우기. 지운 개수를 돌려준다. */
  emptyTrash(deviceId: DeviceCode): Promise<number>;
}

function parseLink(raw: string): string {
  const text = raw.trim();
  let u: URL;
  try {
    u = new URL(text);
  } catch {
    throw new UserInputError("올바른 링크가 아니에요. https:// 로 시작하는 상품 링크를 넣어 주세요.");
  }
  if (u.protocol !== "http:" && u.protocol !== "https:") throw new UserInputError("http/https 링크만 담을 수 있어요.");
  return text;
}

export function createProductService(deps: ProductServiceDeps): ProductService {
  const { repo } = deps;
  const now = deps.now ?? (() => new Date());
  const defer = deps.defer ?? ((task) => void task());
  const deferEvents = deps.deferEvents ?? ((task) => void task());

  /** 휴지통이 아닌 이 기기 상품. */
  async function live(deviceId: DeviceCode, id: string): Promise<Product> {
    const p = await repo.products.get(deviceId, id);
    if (!p || p.deletedAt !== null) throw new NotFoundError();
    return p;
  }

  /** 영구 삭제한 상품의 Storage 썸네일을 지운다(TR-4). 지우기에 실패해도 던지지 않는다. */
  async function removeImages(deviceId: DeviceCode, paths: string[]): Promise<void> {
    await Promise.all(paths.map((path) => repo.images.remove(deviceId, path)));
  }

  /**
   * TR-4 지연 정리: 삭제한 지 30일이 된 이 기기의 휴지통 상품을 영구 삭제한다(크론 없음).
   * 정리에 실패해도 조회·담기를 막지 않는다(다음 조회 때 다시 시도).
   */
  async function purgeExpired(deviceId: DeviceCode): Promise<void> {
    try {
      const { imagePaths } = await repo.products.purgeTrash(deviceId, trashCutoffIso(now()));
      await removeImages(deviceId, imagePaths);
    } catch (e) {
      console.error(`[trash] 지연 정리 실패: ${e instanceof Error ? e.name : "unknown"}`);
    }
  }

  /** 조회 경로용: 지연 정리를 응답 뒤로 미룬다. purgeExpired는 던지지 않으니 실패해도 조회에 영향이 없다. */
  function schedulePurge(deviceId: DeviceCode): void {
    defer(() => purgeExpired(deviceId));
  }

  /** 분석 한 번: 한도를 먼저 보고, 끝나면 성공·실패를 기록한다(실패도 비용이 들어 센다). */
  async function analyze<T>(deviceId: DeviceCode, run: (ex: Extractor) => Promise<T>, onSaved?: (path: string) => void) {
    const since = startOfDayKst(todayKst(now()));
    const [mine, all] = await Promise.all([
      repo.analysis.countSince(deviceId, since),
      repo.analysis.countGlobalSince(deviceId, since),
    ]);
    if (mine >= deps.limits.perDevice || all >= deps.limits.global) throw new LimitExceededError();

    const extractor = deps.makeExtractor(deviceId, async (webp) => {
      const path = await repo.images.save(deviceId, webp);
      onSaved?.(path);
      return path;
    });
    let ok = false;
    try {
      const result = await run(extractor);
      ok = true;
      return result;
    } finally {
      await repo.analysis.record(deviceId, ok, now()).catch(() => undefined);
    }
  }

  async function insertOrCleanup(deviceId: DeviceCode, input: NewProduct, uploaded: string[]): Promise<Product> {
    try {
      return await repo.products.insert(deviceId, input, now());
    } catch (e) {
      await Promise.all(uploaded.map((p) => repo.images.remove(deviceId, p)));
      throw e;
    }
  }

  /**
   * LOG-2·LOG-4·LOG-7 사용 지표: 새로 담았거나 휴지통에서 되살렸을 때 응답 뒤에 기록한다(duplicate는 세지 않는다).
   * 계정 없는 기기의 저장이면 guest_started도 남긴다(repo가 기기마다 한 번만 남긴다). 실패해도 담기를 막지 않는다.
   */
  function recordSaved(deviceId: DeviceCode, result: AddResult): AddResult {
    if (result.notice === "duplicate") return result;
    const at = now();
    const props = {
      channel: deps.channel ?? "web",
      kind: result.product.source === "screenshot" ? "screenshot" : "link",
      restored: result.notice === "restored",
      productId: result.product.id,
    } as const;
    deferEvents(async () => {
      try {
        await repo.events.record(deviceId, { name: "product_saved", props }, at);
        if (!(await repo.accounts.userOf(deviceId))) await repo.events.record(deviceId, { name: "guest_started", props: {} }, at);
      } catch (e) {
        console.error(`[events] 기록 실패: ${e instanceof Error ? e.name : "unknown"}`);
      }
    });
    return result;
  }

  /** 링크 중복·휴지통 복원(TR-5). 분석하지 않는다. */
  async function existing(deviceId: DeviceCode, url: string): Promise<AddResult | null> {
    const found = await repo.products.findByUrl(deviceId, url);
    if (!found) return null;
    if (found.deletedAt === null) return { product: found, notice: "duplicate" };
    const restored = await repo.products.restore(deviceId, found.id, now());
    return restored ? { product: restored, notice: "restored" } : { product: found, notice: "duplicate" };
  }

  return {
    async list(deviceId) {
      schedulePurge(deviceId);
      return repo.products.list(deviceId);
    },

    async addFromLink(deviceId, rawUrl, page) {
      const url = parseLink(rawUrl);
      await purgeExpired(deviceId); // 30일 지난 상품이 복원되지 않게(TR-4)
      const before = await existing(deviceId, url);
      if (before) return recordSaved(deviceId, before);

      // EXT-1: 링크로 못 읽는 쇼핑몰은 분석(횟수 차감) 전에 바로 안내한다
      // 기기에서 읽은 페이지가 있으면 그걸로 분석한다(PAGE-2)
      const unsupported = unsupportedSiteMessage(url);
      if (unsupported && !page) throw new NeedsPageError(unsupported);

      const extracted = await analyze(deviceId, (ex) =>
        page ? ex.extractFromPage({ url, finalUrl: page.finalUrl, html: page.html }) : ex.extractFromLink(url),
      );
      try {
        const product = await insertOrCleanup(
          deviceId,
          { ...extracted, url, category: extracted.category ?? classify(extracted.name) },
          [],
        );
        return recordSaved(deviceId, { product });
      } catch (e) {
        // 같은 링크를 동시에 담은 경우: 먼저 들어간 상품을 돌려준다
        if (e instanceof DuplicateUrlError) {
          const after = await existing(deviceId, url);
          if (after) return recordSaved(deviceId, after);
        }
        throw e;
      }
    },

    async addFromScreenshot(deviceId, input) {
      if (!(IMAGE_TYPES as readonly string[]).includes(input.mimeType)) {
        throw new UserInputError("JPG, PNG, GIF, WEBP 이미지만 분석할 수 있어요.");
      }
      if (input.data.length > MAX_IMAGE_BYTES) throw new UserInputError("이미지가 너무 커요(5MB 이하).");

      const uploaded: string[] = [];
      const extracted = await analyze(
        deviceId,
        (ex) => ex.extractFromScreenshot(input),
        (p) => uploaded.push(p),
      );
      const product = await insertOrCleanup(
        deviceId,
        { ...extracted, source: "screenshot", url: null, category: extracted.category ?? classify(extracted.name) },
        uploaded,
      );
      return recordSaved(deviceId, { product });
    },

    async setStatus(deviceId, id, status) {
      await live(deviceId, id);
      const p = await repo.products.update(deviceId, id, { status }, now());
      if (!p) throw new NotFoundError();
      return p;
    },

    async refreshDiscount(deviceId, id) {
      const current = await live(deviceId, id);
      if (current.source === "screenshot" || !current.url) throw new UserInputError(SCREENSHOT_REFRESH_MESSAGE);
      const url = current.url;
      const fresh = await analyze(deviceId, (ex) => ex.fetchDiscount(url));
      // CARD-5: 새 정보에 종료일이 없으면(대부분의 페이지) 사용자가 넣어 둔 미래 종료일을 지우지 않는다
      const kept =
        current.discount.endsAt && Date.parse(current.discount.endsAt) > now().getTime() ? current.discount.endsAt : null;
      const discount: Discount = fresh.isOnSale && !fresh.endsAt ? { ...fresh, endsAt: kept } : fresh;
      const p = await repo.products.update(deviceId, id, { discount }, now());
      if (!p) throw new NotFoundError();
      return p;
    },

    async setDiscountEnd(deviceId, id, endsOn) {
      let endsAt: string | null = null;
      if (endsOn !== null) {
        if (!isYmd(endsOn)) throw new UserInputError("날짜 형식이 올바르지 않아요.");
        endsAt = endOfDayKst(endsOn);
        if (Date.parse(endsAt) < now().getTime()) throw new UserInputError("이미 지난 날짜예요. 오늘 이후 날짜를 골라 주세요.");
      }
      const current = await live(deviceId, id);
      if (current.status !== "saved") throw new UserInputError("결정 대기 중인 상품만 종료일을 정할 수 있어요.");
      if (!current.discount.isOnSale) throw new UserInputError("할인 중인 상품만 종료일을 정할 수 있어요.");
      const p = await repo.products.update(deviceId, id, { discount: { ...current.discount, endsAt } }, now());
      if (!p) throw new NotFoundError();
      return p;
    },

    async setLink(deviceId, id, rawUrl) {
      const current = await live(deviceId, id);
      const url = parseLink(rawUrl);
      if (current.url === url) return current;
      const taken = await repo.products.findByUrl(deviceId, url);
      if (taken && taken.id !== id) {
        throw new UserInputError(taken.deletedAt === null ? LINK_TAKEN_MESSAGE : LINK_IN_TRASH_MESSAGE);
      }
      try {
        const p = await repo.products.update(deviceId, id, { link: { url, source: sourceOfUrl(url) } }, now());
        if (!p) throw new NotFoundError();
        return p;
      } catch (e) {
        // 같은 링크를 동시에 넣은 경우(위 확인과 저장 사이)
        if (e instanceof DuplicateUrlError) throw new UserInputError(LINK_TAKEN_MESSAGE);
        throw e;
      }
    },

    async setMustBuy(deviceId, id, on) {
      const current = await live(deviceId, id);
      // 이미 켜져 있으면 처음 켠 시각을 유지한다
      const at = on ? (current.mustBuy && current.mustBuyAt ? current.mustBuyAt : now().toISOString()) : null;
      const p = await repo.products.update(deviceId, id, { mustBuy: on, mustBuyNote: null, mustBuyAt: at }, now());
      if (!p) throw new NotFoundError();
      return p;
    },

    async moveToTrash(deviceId, id) {
      const p = await repo.products.softDelete(deviceId, id, now());
      if (!p) throw new NotFoundError();
      return p;
    },

    async listTrash(deviceId) {
      schedulePurge(deviceId);
      const at = now();
      return (await repo.products.listTrash(deviceId)).filter((p) => !p.deletedAt || !isTrashExpired(p.deletedAt, at));
    },

    async trashCount(deviceId) {
      schedulePurge(deviceId);
      return repo.products.countTrash(deviceId, trashCutoffIso(now()));
    },

    async overview(deviceId) {
      schedulePurge(deviceId);
      const [products, trashCount] = await Promise.all([
        repo.products.list(deviceId),
        repo.products.countTrash(deviceId, trashCutoffIso(now())),
      ]);
      return { products, trashCount };
    },

    async restoreFromTrash(deviceId, id) {
      await purgeExpired(deviceId); // 만료 상품이 복원되지 않게 먼저 정리한다(TR-4). 화면 이동 경로가 아니라 기다린다
      const p = await repo.products.restore(deviceId, id, now());
      if (!p) throw new NotFoundError();
      return p;
    },

    async deleteForever(deviceId, id) {
      const gone = await repo.products.purge(deviceId, id);
      if (!gone) throw new NotFoundError();
      if (gone.imagePath) await removeImages(deviceId, [gone.imagePath]);
    },

    async emptyTrash(deviceId) {
      const { count, imagePaths } = await repo.products.purgeTrash(deviceId);
      await removeImages(deviceId, imagePaths);
      return count;
    },
  };
}
