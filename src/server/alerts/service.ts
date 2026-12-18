import type { AlertsResponse, Trigger } from "@/domain/alert";
import type { DeviceCode } from "@/domain/device";
import type { Product } from "@/domain/product";
import { buildCleanupCards, buildMustBuyAlerts, buildScheduleAlerts, countBadge, productIdOfAlertKey } from "@/lib/alerts";
import { addDaysKst, isYmd, todayKst } from "@/lib/kst";
import { NO_DATE_MESSAGE, NOTIFY_DAYS_BEFORE } from "@/lib/schedule";
import { createRuleInterpreter, type ScheduleInterpreter } from "@/server/schedule/interpreter";
import { NotFoundError, UserInputError } from "@/server/products/service";
import type { Repo } from "@/server/repo/types";

/**
 * 알림·일정·정리 카드(SPEC §8.3 MB-3~6, §8.5, §8.6, §8.7). 라우트는 이 서비스만 부르고, 저장소는 repo로만 닿는다.
 * 알림은 조회할 때 계산한다(크론·푸시 없음). 모든 함수는 deviceId를 첫 인자로 받는다.
 * 일정 입력 검사는 이전 triggerStore.add를 옮겼다. 일정 문장은 interpreter(Haiku, 예비 규칙)가 한 번 읽고 해석을 같이 저장한다(SCH-1).
 */

export const TRIGGER_NOT_FOUND = "일정을 찾을 수 없어요.";
export const ALERT_NOT_FOUND = "알림을 찾을 수 없어요.";
export { NO_DATE_MESSAGE } from "@/lib/schedule";
export const BAD_DATE_MESSAGE = "날짜 형식이 올바르지 않아요.";
export const PAST_DATE_MESSAGE = "이미 지난 날짜예요.";
/** 일정 문장 최대 길이. */
export const TRIGGER_TEXT_MAX = 100;

export interface AlertServiceDeps {
  repo: Repo;
  now?: () => Date;
  /** 일정 해석기. 없으면 규칙 파서 */
  interpreter?: ScheduleInterpreter;
}

export interface AlertService {
  /** GET /api/alerts: 알림 화면과 배지(NOTI-2)를 한 번에. */
  overview(deviceId: DeviceCode): Promise<AlertsResponse>;
  /** MB-4 [확인]. 이 기기의 휴지통 밖 상품 알림 키가 아니면 NotFoundError. */
  dismiss(deviceId: DeviceCode, key: string): Promise<void>;
  /** SCH-1: 문장에서 날짜를 읽어 저장. date를 주면 그 날짜를 쓴다. 지난 날짜는 거절. */
  addTrigger(deviceId: DeviceCode, text: string, date?: string): Promise<Trigger>;
  /** SCH-4 확인·다시 보기. */
  setTriggerDismissed(deviceId: DeviceCode, id: string, dismissed: boolean): Promise<Trigger>;
  /** SCH-5 날짜 고치기. 지난 날짜는 거절. */
  setTriggerDate(deviceId: DeviceCode, id: string, date: string): Promise<Trigger>;
  /** SCH-4 일정 지우기. */
  removeTrigger(deviceId: DeviceCode, id: string): Promise<void>;
  /** GET /api/cards (CLN-1). */
  cards(deviceId: DeviceCode): Promise<Product[]>;
}

export function createAlertService(deps: AlertServiceDeps): AlertService {
  const { repo } = deps;
  const now = deps.now ?? (() => new Date());
  const interpreter = deps.interpreter ?? createRuleInterpreter();

  return {
    async overview(deviceId) {
      const at = now();
      const [products, triggers, keys] = await Promise.all([
        repo.products.list(deviceId), // 휴지통 제외(TR-2)
        repo.triggers.list(deviceId),
        repo.dismissals.listKeys(deviceId),
      ]);
      const mustBuy = buildMustBuyAlerts(products, new Set(keys), at);
      const schedule = buildScheduleAlerts(triggers, products, at);
      const cards = buildCleanupCards(products, at);
      return { mustBuy, schedule, badge: countBadge(mustBuy.active, schedule, cards) };
    },

    async dismiss(deviceId, key) {
      const productId = productIdOfAlertKey(key);
      if (!productId) throw new UserInputError("알림 형식이 올바르지 않아요.");
      const p = await repo.products.get(deviceId, productId);
      if (!p || p.deletedAt !== null) throw new NotFoundError(ALERT_NOT_FOUND);
      await repo.dismissals.add(deviceId, key, now());
    },

    async addTrigger(deviceId, text, date) {
      const trimmed = text.trim();
      if (!trimmed) throw new UserInputError("일정을 입력해 주세요.");
      if (trimmed.length > TRIGGER_TEXT_MAX) throw new UserInputError(`일정은 ${TRIGGER_TEXT_MAX}자 안으로 적어 주세요.`);
      if (date !== undefined && !isYmd(date)) throw new UserInputError(BAD_DATE_MESSAGE);
      const at = now();
      // 고른 날짜가 이미 지났으면 해석(모델 호출)도 하지 않는다
      if (date !== undefined && date < todayKst(at)) throw new UserInputError(PAST_DATE_MESSAGE);
      const read = await interpreter.interpret(trimmed, at);
      const when = date ?? read.date;
      if (!when) throw new UserInputError(NO_DATE_MESSAGE);
      if (when < todayKst(at)) throw new UserInputError(PAST_DATE_MESSAGE);
      return repo.triggers.insert(
        deviceId,
        {
          text: trimmed,
          title: read.title,
          date: when,
          notifyOn: addDaysKst(when, -NOTIFY_DAYS_BEFORE),
          interpretation: read.interpretation,
        },
        at,
      );
    },

    async setTriggerDismissed(deviceId, id, dismissed) {
      const t = await repo.triggers.setDismissed(deviceId, id, dismissed);
      if (!t) throw new NotFoundError(TRIGGER_NOT_FOUND);
      return t;
    },

    async setTriggerDate(deviceId, id, date) {
      if (!isYmd(date)) throw new UserInputError(BAD_DATE_MESSAGE);
      if (date < todayKst(now())) throw new UserInputError(PAST_DATE_MESSAGE);
      const t = await repo.triggers.setDate(deviceId, id, date, addDaysKst(date, -NOTIFY_DAYS_BEFORE));
      if (!t) throw new NotFoundError(TRIGGER_NOT_FOUND);
      return t;
    },

    async removeTrigger(deviceId, id) {
      if (!(await repo.triggers.remove(deviceId, id))) throw new NotFoundError(TRIGGER_NOT_FOUND);
    },

    async cards(deviceId) {
      return buildCleanupCards(await repo.products.list(deviceId), now());
    },
  };
}
