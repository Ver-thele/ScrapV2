import "server-only";
import { createClient, isAuthApiError, type AuthError } from "@supabase/supabase-js";
import { RepoError } from "@/server/repo/types";
import { AUTH_MESSAGES, AuthInputError, AuthLimitError, type AuthGateway } from "./types";

/**
 * Supabase Auth 구현. 서버에서만 service role 키로 부른다. 세션은 저장하지 않는다
 * (로그인 상태 = sid 쿠키의 기기가 계정 저장함인지, SPEC §4.1).
 * 가입 확인 메일은 쓰지 않는다. 비밀번호 재설정 메일만 Supabase 템플릿을 우리 주소(#token_hash=…)로 바꿔 둔다(docs/AUTH.md).
 */
export function createSupabaseAuth(opts: { url: string; serviceRoleKey: string }): AuthGateway {
  // 요청마다 새 클라이언트: 로그인 결과(세션)가 다른 요청과 섞이지 않게 한다.
  const client = () =>
    createClient(opts.url, opts.serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });

  return {
    async signUp(email, password) {
      // §4.1 확인 메일을 쓰지 않는다: 관리자 API로 이메일 확인이 끝난 계정을 바로 만든다
      // (대시보드의 Confirm email 설정과 상관없이 메일을 보내지 않는다).
      const { data, error } = await client().auth.admin.createUser({ email, password, email_confirm: true });
      if (error) throw mapError("signUp", error);
      if (!data.user) throw new RepoError();
      return { userId: data.user.id };
    },

    async signIn(email, password) {
      const { data, error } = await client().auth.signInWithPassword({ email, password });
      if (error) throw mapError("signIn", error);
      if (!data.user) throw new AuthInputError(AUTH_MESSAGES.invalidCredentials);
      return { userId: data.user.id };
    },

    async sendPasswordReset(email) {
      const { error } = await client().auth.resetPasswordForEmail(email);
      if (!error) return;
      const mapped = mapError("sendPasswordReset", error);
      // 가입하지 않은 이메일인지 알려 주지 않는다: 횟수 제한만 그대로 알린다.
      if (mapped instanceof AuthLimitError) throw mapped;
    },

    async resetPassword(tokenHash, password) {
      const c = client();
      const verified = await c.auth.verifyOtp({ token_hash: tokenHash, type: "recovery" });
      if (verified.error) throw mapError("resetPassword.verify", verified.error);
      const user = verified.data.user;
      if (!user) throw new AuthInputError(AUTH_MESSAGES.linkExpired);
      const updated = await c.auth.admin.updateUserById(user.id, { password });
      if (updated.error) throw mapError("resetPassword.update", updated.error);
      return { userId: user.id };
    },

    async getEmail(userId) {
      const { data, error } = await client().auth.admin.getUserById(userId);
      if (error) {
        console.error(`[auth] getEmail 실패 (code=${error.code ?? "-"})`);
        return null;
      }
      return data.user?.email ?? null;
    },
  };
}

/** Supabase 오류 → 사용자 문장. 로그에는 코드만 남긴다(이메일이 메시지에 섞일 수 있다). */
function mapError(op: string, error: AuthError): Error {
  const code = error.code ?? "";
  switch (code) {
    case "invalid_credentials":
    case "user_not_found":
      return new AuthInputError(AUTH_MESSAGES.invalidCredentials);
    case "email_exists":
    case "user_already_exists":
      return new AuthInputError(AUTH_MESSAGES.alreadyExists);
    case "email_not_confirmed":
      // 확인 메일을 쓰지 않으므로, 예전 설정으로 가입했다가 확인을 안 한 계정만 여기로 온다
      return new AuthInputError(AUTH_MESSAGES.invalidCredentials);
    case "otp_expired":
    case "flow_state_expired":
    case "flow_state_not_found":
      return new AuthInputError(AUTH_MESSAGES.linkExpired);
    case "weak_password":
      return new AuthInputError(AUTH_MESSAGES.weakPassword);
    case "same_password":
      return new AuthInputError(AUTH_MESSAGES.samePassword);
    case "email_address_invalid":
    case "validation_failed":
      return new AuthInputError(AUTH_MESSAGES.invalidEmail);
    case "signup_disabled":
    case "email_provider_disabled":
      return new AuthInputError(AUTH_MESSAGES.signupDisabled);
    case "over_email_send_rate_limit":
      return new AuthLimitError(AUTH_MESSAGES.mailLimit);
    case "over_request_rate_limit":
      return new AuthLimitError();
  }
  if (isAuthApiError(error) && error.status === 429) return new AuthLimitError();
  console.error(`[auth] ${op} 실패 (code=${code || "-"}, status=${error.status ?? "-"})`);
  return new RepoError();
}
