/**
 * SPEC §4.1 이메일 계정. 비밀번호·메일 발송은 Supabase Auth가 맡고, 우리는 이 인터페이스로만 부른다.
 * 메모리 구현(STORE=memory)은 개발·테스트용이다.
 */
export interface AuthGateway {
  /** 가입한다. 확인 메일은 보내지 않고 바로 쓸 수 있는 계정을 만든다(§4.1 ACC-1). 이미 있는 이메일이면 AuthInputError. */
  signUp(email: string, password: string): Promise<{ userId: string }>;
  /** 맞으면 계정 id. 틀리면 AuthInputError. */
  signIn(email: string, password: string): Promise<{ userId: string }>;
  /** 비밀번호 재설정 메일. 없는 이메일이어도 같은 응답을 준다. */
  sendPasswordReset(email: string): Promise<void>;
  /** 재설정 메일 링크의 token_hash를 확인하고 새 비밀번호로 바꾼다. */
  resetPassword(tokenHash: string, password: string): Promise<{ userId: string }>;
  /** 설정 화면에 보여 줄 이메일. 없으면 null. */
  getEmail(userId: string): Promise<string | null>;
}

/** 사용자에게 그대로 보여 줄 문장(400). 입력한 이메일·비밀번호는 문장에 넣지 않는다. */
export class AuthInputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AuthInputError";
  }
}

/** 메일·요청이 너무 잦다(429). */
export class AuthLimitError extends Error {
  constructor(message = "요청이 너무 잦아요. 잠시 후 다시 시도해 주세요.") {
    super(message);
    this.name = "AuthLimitError";
  }
}

export const AUTH_MESSAGES = {
  invalidCredentials: "이메일이나 비밀번호가 맞지 않아요.",
  alreadyExists: "이미 가입한 이메일이에요. 로그인해 주세요.",
  linkExpired: "링크가 만료됐거나 이미 쓴 링크예요. 메일을 다시 받아 주세요.",
  weakPassword: "더 어려운 비밀번호를 써 주세요. 영문·숫자를 섞으면 좋아요.",
  samePassword: "지금 쓰는 비밀번호와 다른 비밀번호를 입력해 주세요.",
  invalidEmail: "이메일 주소를 확인해 주세요.",
  mailLimit: "메일을 너무 자주 보냈어요. 잠시 후 다시 시도해 주세요.",
  signupDisabled: "지금은 회원가입을 받지 않아요.",
} as const;
