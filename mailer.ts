import "server-only";
import nodemailer from "nodemailer";
import { APP_NAME } from "@/lib/brand";
import type { AlertMail } from "@/lib/emailTemplate";
import type { SmtpConfig } from "@/lib/env";

export type OutgoingMail = AlertMail & { to: string; oneClickOffUrl: string };

/** SPEC §8.13 메일 보내기. SMTP를 쓰는 다른 서비스는 환경변수만, 그 밖에는 이 구현만 바꾼다. */
export interface Mailer {
  /** 메일 아래쪽 '보낸 곳'에 적는 주소. */
  readonly contact: string;
  /** 실패하면 MailError. */
  send(mail: OutgoingMail): Promise<void>;
  close(): void;
}

/** 받는 주소·서버 응답은 담지 않는다(로그에 남을 수 있다). */
export class MailError extends Error {
  constructor(
    readonly code: string,
    /** 확실히 나가지 않았다. 다음 실행에서 다시 보내도 두 번 가지 않는다. */
    readonly notSent: boolean,
    /** 로그인·연결 문제라 다른 메일도 못 보낸다. */
    readonly fatal: boolean,
  ) {
    super(`메일을 보내지 못했어요 (${code})`);
    this.name = "MailError";
  }
}

const FATAL_CODES = new Set(["EAUTH", "ENOAUTH", "EDNS", "ECONNECTION", "EPROXY", "ETLS"]);

/** nodemailer 오류 → MailError. 서버가 거절했거나 연결도 못 했으면 확실히 안 나간 것이고, 보내다 끊기면 알 수 없다. */
export function toMailError(e: unknown): MailError {
  const err = (e ?? {}) as { code?: unknown; responseCode?: unknown };
  const code = typeof err.code === "string" ? err.code : "UNKNOWN";
  const rejected = typeof err.responseCode === "number" && err.responseCode >= 400;
  const fatal = FATAL_CODES.has(code);
  return new MailError(code, fatal || rejected || code === "EENVELOPE", fatal);
}

/** nodemailer에 넘기는 메일. 메일 앱의 [수신 거부] 버튼(MAIL-8, RFC 8058) 머리글을 붙인다. */
export function toMessage({ to, subject, text, html, oneClickOffUrl }: OutgoingMail, sender: string) {
  return {
    from: { name: APP_NAME, address: sender },
    to: { name: "", address: to },
    subject,
    text,
    html,
    headers: {
      "List-Unsubscribe": `<${oneClickOffUrl}>`,
      "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
    },
  };
}

/** 465는 처음부터, 그 밖의 포트(587)는 STARTTLS로 암호화한다. 암호화가 안 되면 보내지 않는다. */
export function smtpSecurity(port: number) {
  return port === 465 ? { secure: true } : { secure: false, requireTLS: true };
}

/** SMTP로 보낸다(기본 Brevo, docs/EMAIL.md). */
export function createSmtpMailer(smtp: SmtpConfig): Mailer {
  const transport = nodemailer.createTransport({
    host: smtp.host,
    port: smtp.port,
    ...smtpSecurity(smtp.port),
    pool: true,
    maxConnections: 1,
    auth: { user: smtp.user, pass: smtp.pass },
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 20_000,
  });
  return {
    contact: smtp.from,
    async send(mail) {
      try {
        await transport.sendMail(toMessage(mail, smtp.from));
      } catch (e) {
        throw toMailError(e);
      }
    },
    close: () => transport.close(),
  };
}

/** STORE=memory용. 보내지 않고 남겨만 둔다. 개발 서버에서는 제목과 링크를 콘솔에 찍는다. */
export function createMemoryMailer(opts: { log?: boolean } = {}): Mailer & { outbox: OutgoingMail[] } {
  const outbox: OutgoingMail[] = [];
  return {
    outbox,
    contact: "dev@example.com",
    async send(mail) {
      outbox.push(mail);
      if (opts.log) console.log(`[mail:memory] ${mail.subject}\n${mail.text}`);
    },
    close() {},
  };
}
