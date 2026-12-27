import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import nodemailer from "nodemailer";
import { describe, expect, it } from "vitest";
import type { Product } from "@/domain/product";
import { EMAIL_COLORS, renderAlertMail } from "@/lib/emailTemplate";
import { smtpSecurity, toMailError, toMessage } from "@/server/email/mailer";
import { newProduct } from "../helpers/products";

const { imagePath: _i, ...base } = newProduct();
const product: Product = {
  ...base,
  id: randomUUID(),
  status: "saved",
  mustBuy: false,
  mustBuyNote: null,
  mustBuyAt: null,
  deletedAt: null,
  createdAt: "2026-12-27T03:00:00.000Z",
  updatedAt: "2026-12-27T03:00:00.000Z",
};
const links = { product: "https://site.example/mail?s=abc", off: "https://site.example/mail/off?t=def" };
const saved = (p: Partial<Product> = {}) =>
  renderAlertMail({ kind: "saved_reminder", product: { ...product, ...p }, daysAgo: 3 }, links, "team@example.com");
const sale = (daysLeft: 0 | 1) =>
  renderAlertMail({ kind: "sale_ending", product, endsOn: "2026-12-31", daysLeft }, links, "team@example.com");

describe("§8.13 MAIL-9 메일 내용", () => {
  it("MAIL-9 제목에 상품 이름이 있고 종류마다 다르다", () => {
    expect(saved().subject).toBe("3일 전에 담은 헤링본 울 니트, 이 상품은 어때요?");
    expect(sale(1).subject).toBe("내일 할인이 끝나요: 헤링본 울 니트");
    expect(sale(0).subject).toBe("오늘 할인이 끝나요: 헤링본 울 니트");
    expect(sale(1).text).toContain("12월 31일 (목)");
  });

  it("MAIL-9 본문(글·HTML)에 가격, 상품 링크, 끄기 링크, 보낸 곳, 확인 안내가 있다", () => {
    for (const body of [saved().text, saved().html, sale(1).text, sale(1).html]) {
      for (const s of ["69,000원", links.product, links.off, "team@example.com", "위시핀", "쇼핑몰에서 확인해 주세요"]) {
        expect(body).toContain(s);
      }
    }
  });

  it("MAIL-9 상품 이름의 HTML은 글자로만 보이고, 줄바꿈은 제목에 들어가지 않고, 긴 이름은 줄인다", () => {
    const m = saved({ name: `<img src=x onerror="a()">\r\nBcc: x@example.com`, brand: "<b>B</b>" });
    expect(m.html).not.toContain("<img src=x");
    expect(m.html).not.toContain("<b>B</b>");
    expect(m.subject).not.toMatch(/[\r\n]/);
    expect(saved({ name: "가".repeat(100) }).subject.length).toBeLessThan(80);
  });

  it("MAIL-9 https 사진만 넣는다(스크린샷 썸네일은 본인 쿠키가 있어야 보인다)", () => {
    expect(saved().html).toContain('src="https://image.example.com/a.jpg"');
    expect(saved({ imageUrl: "/api/images/a.webp" }).html).not.toContain("<img");
    expect(saved({ imageUrl: null }).html).not.toContain("<img");
  });

  it("MAIL-9 메일 색은 tokens.css의 밝은 테마와 같다", () => {
    const css = readFileSync(path.resolve(import.meta.dirname, "../../src/styles/tokens.css"), "utf8");
    const light = css.slice(0, css.indexOf("@media ("));
    for (const [name, value] of Object.entries(EMAIL_COLORS)) expect(light).toContain(`${name}: ${value};`);
  });

  it("MAIL-8 메일 앱의 [수신 거부] 머리글이 실제 메일에 들어간다", async () => {
    const mail = { ...sale(1), to: "me@example.com", oneClickOffUrl: "https://site.example/api/email/off?t=def" };
    const info = await nodemailer
      .createTransport({ streamTransport: true, buffer: true })
      .sendMail(toMessage(mail, "team@example.com"));
    const raw = String((info as unknown as { message: Buffer }).message);
    expect(raw).toMatch(/^List-Unsubscribe: <https:\/\/site\.example\/api\/email\/off\?t=def>/m);
    expect(raw).toMatch(/^List-Unsubscribe-Post: List-Unsubscribe=One-Click/m);
    expect(raw).toMatch(/^To: me@example\.com/m);
    expect(raw).toMatch(/^From: .*<team@example\.com>/m);
  });
});

describe("§8.13 MAIL-6 SMTP 암호화", () => {
  it("MAIL-6 465는 처음부터, 587은 STARTTLS를 반드시 쓴다", () => {
    expect(smtpSecurity(465)).toEqual({ secure: true });
    expect(smtpSecurity(587)).toEqual({ secure: false, requireTLS: true });
  });
});

describe("§8.13 MAIL-5 발송 오류 구분", () => {
  it.each([
    [{ code: "EAUTH", responseCode: 535 }, { notSent: true, fatal: true }],
    [{ code: "ECONNECTION" }, { notSent: true, fatal: true }],
    [{ code: "EENVELOPE", responseCode: 550 }, { notSent: true, fatal: false }],
    [{ code: "EMESSAGE", responseCode: 552 }, { notSent: true, fatal: false }],
    [{ code: "ETIMEDOUT" }, { notSent: false, fatal: false }],
    [new Error("socket"), { notSent: false, fatal: false }],
  ])("MAIL-5 %o", (raw, expected) => {
    expect(toMailError(raw)).toMatchObject(expected);
  });

  it("LOG-8 오류 문장에 받는 주소를 담지 않는다", () => {
    const e = toMailError(Object.assign(new Error("550 no such user me@example.com"), { code: "EENVELOPE" }));
    expect(e.message).not.toContain("me@example.com");
  });
});
