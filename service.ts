import type { DeviceCode } from "@/domain/device";
import {
  EmailAlertsRequestSchema,
  EmailClickRequestSchema,
  EmailOffRequestSchema,
  type EmailAlertsResponse,
  type EmailClickResponse,
  type EmailRunResult,
} from "@/domain/emailAlert";
import type { ServerEvent } from "@/domain/event";
import { pickEmailAlerts } from "@/lib/emailAlerts";
import { renderAlertMail } from "@/lib/emailTemplate";
import type { AuthGateway } from "@/server/auth/types";
import { UserInputError } from "@/server/products/service";
import type { EmailRecipient, Repo } from "@/server/repo/types";
import { MailError, type Mailer } from "./mailer";

/** Brevo 무료 요금제는 하루 300통까지다. 비밀번호 재설정 메일이 같은 계정을 쓸 수 있어 50통을 남겨 둔다. */
export const MAX_EMAILS_PER_RUN = 250;
/** 함수가 끊기기 전에(maxDuration 300초) 스스로 멈춘다. 못 보낸 것은 다음 실행에서 보낸다. */
export const RUN_BUDGET_MS = 240_000;

const INVALID = "링크가 올바르지 않아요. 메일의 링크를 다시 눌러 주세요.";

export interface EmailAlertService {
  /** 설정 화면용. 계정이 아니면 null. */
  status(deviceId: DeviceCode): Promise<EmailAlertsResponse | null>;
  /** MAIL-1 설정에서 켜고 끈다. */
  setAlerts(deviceId: DeviceCode, input: unknown): Promise<EmailAlertsResponse>;
  /** MAIL-7 메일의 [살지 정하기]. 누른 것을 기록하고, 이 브라우저가 그 저장함이면 상품 카드 주소를 준다. */
  click(viewer: DeviceCode | null, input: unknown): Promise<EmailClickResponse>;
  /** MAIL-8 메일의 끄기 링크. 이미 꺼졌거나 모르는 토큰이어도 똑같이 성공으로 답한다. */
  off(input: unknown): Promise<void>;
  /** MAIL-6 하루 한 번 도는 발송. */
  run(mailer: Mailer, siteUrl: string): Promise<EmailRunResult>;
}

export function createEmailAlertService(deps: {
  repo: Repo;
  auth: Pick<AuthGateway, "getEmail">;
  now?: () => Date;
}): EmailAlertService {
  const { repo, auth, now = () => new Date() } = deps;

  /** LOG-7과 같다: 기록에 실패해도 하던 일은 성공이다. */
  async function record(deviceId: DeviceCode, event: ServerEvent) {
    await repo.events.record(deviceId, event, now()).catch((e: unknown) => {
      console.error(`[events] 기록 실패: ${e instanceof Error ? e.name : "unknown"}`);
    });
  }

  return {
    async status(deviceId) {
      const enabled = await repo.emailAlerts.isOn(deviceId);
      return enabled === null ? null : { enabled };
    },

    async setAlerts(deviceId, input) {
      const parsed = EmailAlertsRequestSchema.safeParse(input);
      if (!parsed.success) throw new UserInputError("입력한 내용을 다시 확인해 주세요.");
      if ((await repo.emailAlerts.isOn(deviceId)) === null) throw new UserInputError("로그인하면 이메일 알림을 받을 수 있어요.");
      const { enabled } = parsed.data;
      const changed = await repo.emailAlerts.set(deviceId, enabled, now());
      if (changed && !enabled) await record(deviceId, { name: "email_unsubscribed", props: { from: "settings" } });
      return { enabled };
    },

    async click(viewer, input) {
      const parsed = EmailClickRequestSchema.safeParse(input);
      if (!parsed.success) throw new UserInputError(INVALID);
      const send = await repo.emailAlerts.findSend(parsed.data.id);
      // 영구 삭제된 상품이면 저장함으로 보낸다
      if (!send) return { href: "/saved" };
      await record(send.deviceId, { name: "email_clicked", props: { productId: send.productId, kind: send.kind } });
      return { href: viewer === send.deviceId ? `/saved/all#p-${send.productId}` : null };
    },

    async off(input) {
      const parsed = EmailOffRequestSchema.safeParse(input);
      if (!parsed.success) throw new UserInputError(INVALID);
      const deviceId = await repo.emailAlerts.offByToken(parsed.data.token);
      if (deviceId) await record(deviceId, { name: "email_unsubscribed", props: { from: "mail" } });
    },

    async run(mailer, siteUrl) {
      const startedAt = now().getTime();
      const recipients = await repo.emailAlerts.recipients();
      const result: EmailRunResult = { recipients: recipients.length, sent: 0, failed: 0, stoppedEarly: false };
      const outOfBudget = () => result.sent >= MAX_EMAILS_PER_RUN || now().getTime() - startedAt >= RUN_BUDGET_MS;

      async function sendTo({ deviceId, userId, offToken }: EmailRecipient) {
        const picks = pickEmailAlerts(await repo.products.list(deviceId), await repo.emailAlerts.sends(deviceId), now());
        if (picks.length === 0) return;
        const to = await auth.getEmail(userId);
        if (!to) return;

        for (const pick of picks) {
          if (outOfBudget()) {
            result.stoppedEarly = true;
            return;
          }
          const sendId = await repo.emailAlerts.claim(deviceId, pick.product.id, pick.kind, now());
          if (!sendId) continue; // 동시에 돈 다른 실행이 먼저 잡았다
          // 메일 서비스가 링크를 자기 주소로 감싸도(클릭 추적) 값이 남게 해시가 아니라 쿼리로 넣는다.
          // 두 값으로 할 수 있는 건 클릭 기록과 알림 끄기뿐이라 서버 로그에 남아도 괜찮다
          const links = { product: `${siteUrl}/mail?s=${sendId}`, off: `${siteUrl}/mail/off?t=${offToken}` };
          try {
            await mailer.send({
              ...renderAlertMail(pick, links, mailer.contact),
              to,
              oneClickOffUrl: `${siteUrl}/api/email/off?t=${offToken}`,
            });
          } catch (e) {
            result.failed += 1;
            const err = e instanceof MailError ? e : null;
            console.error(`[email] 발송 실패 (code=${err?.code ?? "UNKNOWN"})`);
            // 나갔는지 알 수 없으면 자리를 그대로 둔다: 못 받는 것보다 두 번 받는 게 더 나쁘다
            if (err?.notSent) await repo.emailAlerts.release(deviceId, sendId);
            if (err?.fatal) throw err;
            continue;
          }
          result.sent += 1;
          await repo.emailAlerts.markSent(deviceId, sendId, now());
          await record(deviceId, { name: "email_sent", props: { productId: pick.product.id, kind: pick.kind } });
        }
      }

      for (const recipient of recipients) {
        if (outOfBudget()) result.stoppedEarly = true;
        if (result.stoppedEarly) break;
        try {
          await sendTo(recipient);
        } catch (e) {
          if (e instanceof MailError && e.fatal) {
            result.stoppedEarly = true;
            break;
          }
          // 한 사람 것이 실패해도 나머지는 보낸다
          console.error(`[email] 한 계정을 건너뜀: ${e instanceof Error ? e.name : "unknown"}`);
        }
      }
      return result;
    },
  };
}
