/** SPEC §8.13 MAIL-9 알림 메일의 제목과 본문. 상품 이름은 쇼핑몰에서 온 신뢰하지 않는 데이터라 반드시 escape한다. */
import { APP_NAME } from "./brand";
import type { EmailAlertPick } from "./emailAlerts";
import { formatKst } from "./kst";
import { currentPrice, won } from "./productView";

/** 메일은 CSS 변수를 못 써서 값을 그대로 넣는다. tokens.css의 밝은 테마와 같은지 테스트가 확인한다. */
export const EMAIL_COLORS = {
  "--bg": "#f2f4f6",
  "--surface": "#ffffff",
  "--text": "#191f28",
  "--sub": "#4e5968",
  "--muted": "#636e7b",
  "--primary-strong": "#2862d9",
  "--on-primary": "#ffffff",
} as const;
const c = EMAIL_COLORS;

const NAME_MAX = 40;

export type AlertMail = { subject: string; text: string; html: string };
export type AlertMailLinks = { product: string; off: string };

const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]!);

/** 줄바꿈·제어 문자를 없애고(제목에 들어간다) 길면 줄인다. */
function shortName(name: string): string {
  const flat = name.replace(/[\p{C}\s]+/gu, " ").trim();
  const chars = [...flat];
  return chars.length > NAME_MAX ? `${chars.slice(0, NAME_MAX).join("")}…` : flat;
}

function wording(pick: EmailAlertPick, name: string): { subject: string; lead: string } {
  if (pick.kind === "sale_ending") {
    const day = pick.daysLeft === 0 ? "오늘" : "내일";
    return {
      subject: `${day} 할인이 끝나요: ${name}`,
      lead: `담아 둔 상품의 할인이 ${day}, ${formatKst(pick.endsOn)}에 끝나요. 놓치기 전에 살지 정해 보세요.`,
    };
  }
  return {
    subject: `${pick.daysAgo}일 전에 담은 ${name}, 이 상품은 어때요?`,
    lead: "담아 둔 상품이 아직 기다리고 있어요. 살지 말지 지금 정해 볼까요?",
  };
}

/** https 사진만 넣는다. 스크린샷 썸네일(/api/images/…)은 본인 쿠키가 있어야 보여서 뺀다. */
function mailImage(url: string | null): string | null {
  return url && /^https:\/\//i.test(url) ? url : null;
}

export function renderAlertMail(pick: EmailAlertPick, links: AlertMailLinks, contact: string): AlertMail {
  const { product } = pick;
  const name = shortName(product.name);
  const brand = product.brand ? shortName(product.brand) : null;
  const price = `마지막으로 확인한 가격 ${won(currentPrice(product))}`;
  const { subject, lead } = wording(pick, name);
  const caution = "실제 가격과 할인 기간은 쇼핑몰에서 확인해 주세요.";
  const why = `${APP_NAME} 설정에서 이메일 알림을 켜서 보내는 메일이에요.`;
  const image = mailImage(product.imageUrl);

  const text = [
    lead,
    "",
    ...(brand ? [brand] : []),
    name,
    price,
    "",
    `살지 정하기: ${links.product}`,
    "",
    caution,
    why,
    `보낸 곳: ${APP_NAME} (${contact})`,
    `이메일 알림 끄기: ${links.off}`,
  ].join("\n");

  const html = `<!doctype html>
<html lang="ko">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escapeHtml(subject)}</title></head>
<body style="margin:0;padding:24px 12px;background:${c["--bg"]};color:${c["--text"]};font-family:-apple-system,BlinkMacSystemFont,'Apple SD Gothic Neo','Malgun Gothic',sans-serif;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;margin:0 auto;background:${c["--surface"]};border-radius:12px;">
<tr><td style="padding:24px;">
<p style="margin:0 0 16px;font-size:14px;font-weight:700;color:${c["--primary-strong"]};">${APP_NAME}</p>
<p style="margin:0 0 20px;font-size:16px;line-height:1.6;">${escapeHtml(lead)}</p>
${image ? `<img src="${escapeHtml(image)}" alt="" width="200" style="display:block;width:200px;max-width:100%;height:auto;border-radius:8px;margin:0 0 12px;">\n` : ""}${brand ? `<p style="margin:0;font-size:13px;color:${c["--muted"]};">${escapeHtml(brand)}</p>\n` : ""}<p style="margin:0 0 4px;font-size:16px;font-weight:700;">${escapeHtml(name)}</p>
<p style="margin:0 0 20px;font-size:14px;color:${c["--sub"]};">${price}</p>
<a href="${escapeHtml(links.product)}" style="display:inline-block;padding:12px 20px;border-radius:10px;background:${c["--primary-strong"]};color:${c["--on-primary"]};font-size:15px;font-weight:700;text-decoration:none;">살지 정하기</a>
<p style="margin:24px 0 0;font-size:12px;line-height:1.7;color:${c["--muted"]};">${caution}<br>${why}<br>보낸 곳: ${APP_NAME} (${escapeHtml(contact)})<br><a href="${escapeHtml(links.off)}" style="color:${c["--muted"]};">이메일 알림 끄기</a></p>
</td></tr>
</table>
</body>
</html>`;

  return { subject, text, html };
}
