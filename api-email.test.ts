import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { emailAlertsConfig, parseEnv } from "@/lib/env";
import { shouldShowOnboarding } from "@/lib/onboarding";

/** SPEC §8.13 이메일 알림의 라우트·화면·설정. */

let cookieValue: string | undefined;
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (name === "sid" && cookieValue !== undefined ? { name, value: cookieValue } : undefined),
  }),
  headers: async () => new Headers({ "user-agent": "Mozilla/5.0" }),
}));

const SECRET = "cron-secret-for-tests";
beforeEach(() => {
  cookieValue = randomUUID();
  vi.stubEnv("STORE", "memory");
  vi.stubEnv("EXTRACTOR", "mock");
  vi.stubEnv("ANTHROPIC_API_KEY", "");
  vi.stubEnv("CRON_SECRET", SECRET);
  vi.spyOn(console, "log").mockImplementation(() => {});
});

const post = (url: string, body?: unknown, headers: Record<string, string> = {}) =>
  new Request(`http://localhost${url}`, { method: "POST", headers, body: body === undefined ? undefined : JSON.stringify(body) });
const cron = async (authorization?: string) =>
  (await import("@/app/api/cron/email/route")).GET(
    new Request("http://localhost/api/cron/email", { headers: authorization ? { authorization } : {} }),
  );
async function signUp() {
  const { getAccountService } = await import("@/server/auth");
  const { deviceId } = await getAccountService().signUp(cookieValue!, { email: `${randomUUID()}@example.com`, password: "correct-horse-9" });
  cookieValue = deviceId;
}
async function settingsHtml() {
  const { default: Page } = await import("@/app/settings/page");
  return renderToStaticMarkup(await Page());
}

describe("§8.13 GET /api/cron/email", () => {
  it("MAIL-6 비밀값이 없거나 틀리면 401", async () => {
    expect((await cron()).status).toBe(401);
    expect((await cron("Bearer wrong")).status).toBe(401);
    vi.stubEnv("CRON_SECRET", "");
    expect((await cron("Bearer ")).status).toBe(401);
  });

  it("MAIL-6 맞으면 돌고, 응답에는 수만 있다", async () => {
    const res = await cron(`Bearer ${SECRET}`);
    expect(res.status).toBe(200);
    expect(Object.keys(await res.json()).sort()).toEqual(["failed", "recipients", "sent", "stoppedEarly"]);
  });

  it("MAIL-6 vercel.json: 하루 한 번, 한국 시간 9시대(UTC 0시)", () => {
    const { crons } = JSON.parse(readFileSync(path.resolve(__dirname, "../vercel.json"), "utf8"));
    expect(crons).toEqual([{ path: "/api/cron/email", schedule: "0 0 * * *" }]);
  });
});

describe("§8.13 POST /api/email/*", () => {
  it("MAIL-1 게스트는 400, 로그인하면 켜고 끌 수 있고, 다른 사이트에서 오면 403", async () => {
    const { POST } = await import("@/app/api/email/alerts/route");
    expect((await POST(post("/api/email/alerts", { enabled: true }))).status).toBe(400);
    await signUp();
    expect((await POST(post("/api/email/alerts", { enabled: true }, { origin: "https://evil.example" }))).status).toBe(403);
    const res = await POST(post("/api/email/alerts", { enabled: true }));
    expect(await res.json()).toEqual({ enabled: true });
    expect((await POST(post("/api/email/alerts", { enabled: "yes" }))).status).toBe(400);
  });

  it("MAIL-7 형식이 틀린 번호는 400, 모르는 번호는 저장함으로", async () => {
    const { POST } = await import("@/app/api/email/click/route");
    expect((await POST(post("/api/email/click", { id: "x" }))).status).toBe(400);
    expect(await (await POST(post("/api/email/click", { id: randomUUID() }))).json()).toEqual({ href: "/saved" });
  });

  it("MAIL-8 화면(JSON)과 메일 앱의 원클릭(주소의 t) 둘 다 끈다. GET은 없다", async () => {
    const route = await import("@/app/api/email/off/route");
    expect("GET" in route).toBe(false);
    const { getRepo } = await import("@/server/repo");
    await signUp();
    const repo = getRepo();
    for (const oneClick of [false, true]) {
      await repo.emailAlerts.set(cookieValue!, true);
      const { offToken } = (await repo.emailAlerts.recipients()).find((r) => r.deviceId === cookieValue)!;
      const req = oneClick
        ? new Request(`http://localhost/api/email/off?t=${offToken}`, { method: "POST", body: new URLSearchParams({ "List-Unsubscribe": "One-Click" }) })
        : post("/api/email/off", { token: offToken });
      expect((await route.POST(req)).status).toBe(200);
      expect(await repo.emailAlerts.isOn(cookieValue!)).toBe(false);
    }
    expect((await route.POST(post("/api/email/off", { token: "x" }))).status).toBe(400);
  });
});

describe("§8.13 MAIL-1 설정 화면", () => {
  it("MAIL-1 로그인했을 때만 스위치가 보이고, 기본은 꺼짐", async () => {
    expect(await settingsHtml()).not.toContain("이메일로 받기");
    await signUp();
    const html = await settingsHtml();
    expect(html).toContain("이메일로 받기");
    expect(html.slice(html.indexOf("이메일로 받기")).split(">")[2]).not.toContain("checked");
  });
});

describe("§8.13 메일에서 오는 화면", () => {
  it("MAIL-7·8 처음 여는 브라우저에서도 온보딩이 가리지 않는다", () => {
    expect(shouldShowOnboarding(null, "/mail")).toBe(false);
    expect(shouldShowOnboarding(null, "/mail/off")).toBe(false);
  });

  it("MAIL-7·8 화면이 그려진다", async () => {
    const { default: Mail } = await import("@/app/mail/page");
    const { default: Off } = await import("@/app/mail/off/page");
    expect(renderToStaticMarkup(createElement(Mail))).toContain("상품을 여는 중이에요");
    expect(renderToStaticMarkup(createElement(Off))).toContain("이메일 알림 끄기");
  });
});

describe("§8.13 환경변수", () => {
  const full = {
    SUPABASE_URL: "https://example.supabase.co",
    SUPABASE_SERVICE_ROLE_KEY: "test-service-key",
    SMTP_USER: "login@smtp.example.com",
    SMTP_PASS: "smtp-key",
    MAIL_FROM: "team@example.com",
    CRON_SECRET: SECRET,
    SITE_URL: "https://site.example/",
  };
  const config = (over: Record<string, string> = {}) => emailAlertsConfig(parseEnv({ ...full, ...over }));

  it("MAIL-6 다 있으면 켜진다. 기본은 Brevo이고, 보내는 주소는 로그인 아이디와 따로다", () => {
    expect(config()).toEqual({ siteUrl: "https://site.example", smtp: { host: "smtp-relay.brevo.com", port: 587, user: "login@smtp.example.com", pass: "smtp-key", from: "team@example.com" } });
    expect(config({ SMTP_HOST: "smtp.example.com", SMTP_PORT: "465" })?.smtp).toMatchObject({ host: "smtp.example.com", port: 465 });
    expect(config({ SITE_URL: "", VERCEL_PROJECT_PRODUCTION_URL: "a.vercel.app" })?.siteUrl).toBe("https://a.vercel.app");
  });

  it.each([{ SMTP_USER: "" }, { MAIL_FROM: "" }, { MAIL_FROM: "위시핀" }, { SMTP_PORT: "abc" }, { SMTP_PASS: "" }, { CRON_SECRET: "" }, { CRON_SECRET: "short" }, { SITE_URL: "site" }])(
    "MAIL-6 %o이면 알림만 꺼지고 사이트는 그대로 돈다",
    (over) => {
      expect(config(over as unknown as Record<string, string>)).toBeNull();
    },
  );
});
