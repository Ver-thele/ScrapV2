import type { DeviceCode } from "@/domain/device";
import type { Discount, Product, ProductNotice, ProductStatus } from "@/domain/product";
import { endOfDayKst, isYmd, startOfDayKst, todayKst } from "@/lib/kst";
import { classify } from "@/server/extractor/classifier";
import { IMAGE_TYPES, MAX_IMAGE_BYTES } from "@/server/extractor/llm";
import type { Extractor, ScreenshotInput } from "@/server/extractor/types";
import { DuplicateUrlError, type NewProduct, type Repo } from "@/server/repo/types";

/**
 * 상품 담기·결정·할인 관리(SPEC §6, §8.2, §9). 라우트는 이 서비스만 부르고, 저장소는 repo로만 닿는다.
 * 모든 함수는 deviceId를 첫 인자로 받는다. 다른 기기·휴지통 상품은 NotFoundError(404).
 */

export const LIMIT_MESSAGE = "오늘 분석 횟수를 다 썼어요. 내일 다시 시도해 주세요.";
export const SCREENSHOT_REFRESH_MESSAGE = "링크로 담은 상품만 할인 새로고침이 가능해요";

/** 사용자가 고칠 수 있는 입력 문제(400). 문장은 그대로 화면에 보인다. */
export class UserInputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UserInputError";
  }
}
export class NotFoundError extends Error {
  constructor() {
    super("상품을 찾을 수 없어요.");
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
}

export type AddResult = { product: Product; notice?: ProductNotice };

export interface ProductService {
  list(deviceId: DeviceCode): Promise<Product[]>;
  addFromLink(deviceId: DeviceCode, rawUrl: string): Promise<AddResult>;
  addFromScreenshot(deviceId: DeviceCode, input: ScreenshotInput): Promise<AddResult>;
  setStatus(deviceId: DeviceCode, id: string, status: ProductStatus): Promise<Product>;
  refreshDiscount(deviceId: DeviceCode, id: string): Promise<Product>;
  setDiscountEnd(deviceId: DeviceCode, id: string, endsOn: string | null): Promise<Product>;
  moveToTrash(deviceId: DeviceCode, id: string): Promise<Product>;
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

  /** 휴지통이 아닌 이 기기 상품. */
  async function live(deviceId: DeviceCode, id: string): Promise<Product> {
    const p = await repo.products.get(deviceId, id);
    if (!p || p.deletedAt !== null) throw new NotFoundError();
    return p;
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
      return repo.products.list(deviceId);
    },

    async addFromLink(deviceId, rawUrl) {
      const url = parseLink(rawUrl);
      const before = await existing(deviceId, url);
      if (before) return before;

      const extracted = await analyze(deviceId, (ex) => ex.extractFromLink(url));
      try {
        const product = await insertOrCleanup(
          deviceId,
          { ...extracted, url, category: extracted.category ?? classify(extracted.name) },
          [],
        );
        return { product };
      } catch (e) {
        // 같은 링크를 동시에 담은 경우: 먼저 들어간 상품을 돌려준다
        if (e instanceof DuplicateUrlError) {
          const after = await existing(deviceId, url);
          if (after) return after;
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
      return { product };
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

    async moveToTrash(deviceId, id) {
      const p = await repo.products.softDelete(deviceId, id, now());
      if (!p) throw new NotFoundError();
      return p;
    },
  };
}
