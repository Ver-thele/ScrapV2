import { z } from "zod";

/**
 * SPEC §4.1 이메일 계정(선택). 로그인하지 않아도 기기 코드로 그대로 쓴다.
 * 로그인하면 계정의 저장함(기기)으로 sid 쿠키가 바뀌고, 이 기기에 담아 둔 것은 그 저장함으로 합쳐진다.
 * 가입 확인 메일은 쓰지 않는다: 가입하면 바로 로그인된다.
 */
export const PASSWORD_MIN = 8;
/** Supabase Auth(bcrypt)가 72바이트까지만 쓴다. */
export const PASSWORD_MAX = 72;

export const EmailSchema = z.string().trim().toLowerCase().pipe(z.email().max(254));
export const PasswordSchema = z.string().min(PASSWORD_MIN).max(PASSWORD_MAX);
/** 메일 링크의 token_hash. 형식은 Supabase가 정하므로 길이만 본다. */
export const TokenHashSchema = z.string().trim().min(8).max(512);

export const SignupRequestSchema = z.object({ email: z.string(), password: z.string() });
export type SignupRequest = z.infer<typeof SignupRequestSchema>;

export const LoginRequestSchema = z.object({ email: z.string(), password: z.string() });
export type LoginRequest = z.infer<typeof LoginRequestSchema>;

export const ForgotRequestSchema = z.object({ email: z.string() });
export type ForgotRequest = z.infer<typeof ForgotRequestSchema>;

export const ResetRequestSchema = z.object({ tokenHash: z.string(), password: z.string() });
export type ResetRequest = z.infer<typeof ResetRequestSchema>;

/**
 * §4.1 시작 화면에서 [게스트로 로그인]을 고른 브라우저. 다음부터 시작 화면(/)을 건너뛰고 저장함으로 간다.
 * 값은 "guest"뿐이고 비밀이 아니라 브라우저에서 쓴다.
 */
export const ENTRY_COOKIE = "scrap_entry";
export const ENTRY_MAX_AGE_SECONDS = 400 * 24 * 60 * 60;

/** 가입·로그인·비밀번호 재설정 성공. merged = 이 기기에서 계정 저장함으로 옮긴 상품 수. */
export const SignedInResponseSchema = z.object({ ok: z.literal(true), merged: z.number().int().nonnegative() });
export type SignedInResponse = z.infer<typeof SignedInResponseSchema>;
