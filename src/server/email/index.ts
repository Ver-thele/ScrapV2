import "server-only";
import { emailAlertsConfig, getEnv } from "@/lib/env";
import { getAuthGateway } from "@/server/auth";
import { getRepo } from "@/server/repo";
import { createMemoryMailer, createSmtpMailer, type Mailer } from "./mailer";
import { createEmailAlertService, type EmailAlertService } from "./service";

/** 라우트·화면은 이 함수로만 이메일 알림에 닿는다. */
export function getEmailAlertService(): EmailAlertService {
  return createEmailAlertService({ repo: getRepo(), auth: getAuthGateway() });
}

/** SPEC §8.13 환경변수가 다 있어서 알림을 쓸 수 있는지. */
export function emailAlertsReady(): boolean {
  return emailAlertsConfig(getEnv()) !== null;
}

/** 발송에 필요한 것. 설정이 안 됐으면 null. 다 쓰면 mailer.close(). */
export function getMailSender(): { mailer: Mailer; siteUrl: string } | null {
  const config = emailAlertsConfig(getEnv());
  if (!config) return null;
  const mailer = config.smtp ? createSmtpMailer(config.smtp) : createMemoryMailer({ log: process.env.NODE_ENV === "development" });
  return { mailer, siteUrl: config.siteUrl };
}
