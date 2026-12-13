import "server-only";
import { z } from "zod";
import type { ExtractorMode } from "@/domain/device";

/**
 * 서버 환경변수. 요청 시점에 검증한다(빌드 때 값이 없어도 된다).
 * 오류 문장에는 변수 이름만 넣고 값은 넣지 않는다.
 */
const blankToUndefined = (v: unknown) => {
  if (typeof v !== "string") return v;
  const t = v.trim();
  return t === "" ? undefined : t;
};
const opt = <T extends z.ZodType>(schema: T) => z.preprocess(blankToUndefined, schema.optional());

const EnvSchema = z
  .object({
    STORE: z.preprocess(blankToUndefined, z.enum(["memory", "supabase"]).default("supabase")),
    // 대시보드에서 ".../rest/v1/"까지 복사하는 일이 많아 프로젝트 주소(origin)만 남긴다.
    // 경로가 남으면 supabase-js가 /rest/v1을 한 번 더 붙여 PGRST125가 난다.
    SUPABASE_URL: opt(z.url().transform((u) => new URL(u).origin)),
    SUPABASE_SERVICE_ROLE_KEY: opt(z.string()),
    ANTHROPIC_API_KEY: opt(z.string()),
    EXTRACTOR: opt(z.enum(["mock", "real"])),
    LIMIT_PER_DEVICE: z.preprocess(blankToUndefined, z.coerce.number().int().positive().default(40)),
    LIMIT_GLOBAL: z.preprocess(blankToUndefined, z.coerce.number().int().positive().default(400)),
    NEXT_PUBLIC_IOS_SHORTCUT_URL: opt(z.url()),
    /** SPEC §14 안드로이드 앱 APK 받는 곳. 비어 있으면 설정의 '앱 받기' 카드가 "준비 중이에요" */
    NEXT_PUBLIC_ANDROID_APK_URL: opt(z.url()),
  })
  .superRefine((env, ctx) => {
    if (env.STORE !== "supabase") return;
    if (!env.SUPABASE_URL) ctx.addIssue({ code: "custom", path: ["SUPABASE_URL"], message: "STORE=supabase면 필요해요" });
    if (!env.SUPABASE_SERVICE_ROLE_KEY)
      ctx.addIssue({ code: "custom", path: ["SUPABASE_SERVICE_ROLE_KEY"], message: "STORE=supabase면 필요해요" });
    else if (isBrowserKey(env.SUPABASE_SERVICE_ROLE_KEY))
      ctx.addIssue({
        code: "custom",
        path: ["SUPABASE_SERVICE_ROLE_KEY"],
        message: "anon/publishable 키가 들어 있어요. service_role(secret) 키를 넣어 주세요",
      });
  });

/**
 * 브라우저용 키(anon JWT, sb_publishable_)인지. RLS 정책이 없으니 이 키로는 모든 쓰기가 42501로 막힌다.
 * 키 값 자체는 어디에도 남기지 않는다.
 */
function isBrowserKey(key: string): boolean {
  if (key.startsWith("sb_publishable_")) return true;
  const payload = key.split(".")[1];
  if (!payload) return false;
  try {
    const claims = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as { role?: unknown };
    return claims.role === "anon" || claims.role === "authenticated";
  } catch {
    return false;
  }
}

export type Env = z.infer<typeof EnvSchema>;

export function parseEnv(source: Record<string, string | undefined>): Env {
  const result = EnvSchema.safeParse(source);
  if (!result.success) {
    // 이름과 우리가 쓴 설명만 넣는다(zod 기본 문장에는 값이 섞일 수 있어 custom만 설명을 붙인다).
    const names = [
      ...new Set(
        result.error.issues.map((i) => (i.code === "custom" ? `${i.path.join(".")}(${i.message})` : i.path.join("."))),
      ),
    ].join(", ");
    throw new Error(`환경변수 설정을 확인해 주세요: ${names}`);
  }
  return result.data;
}

/** 매번 process.env를 읽는다(값이 작아 비용이 거의 없고, 테스트에서 바꾸기 쉽다). */
export function getEnv(): Env {
  return parseEnv(process.env);
}

/** SPEC §2 Mock first: 키가 없거나 EXTRACTOR=mock이면 mock. */
export function extractorMode(env: Env): ExtractorMode {
  return env.ANTHROPIC_API_KEY && env.EXTRACTOR !== "mock" ? "real" : "mock";
}
