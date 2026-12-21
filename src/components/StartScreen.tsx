import { APP_DESCRIPTION } from "@/lib/brand";
import { StartLogin } from "./AuthForms";
import { Wordmark } from "./Wordmark";

/**
 * SPEC §4.1 시작 화면: 이메일·비밀번호 → [로그인], 그 아래 [게스트로 로그인].
 * 시작 화면에서는 내비(탭바)를 숨긴다(styles/auth.css의 .shell:has(.start)). 온보딩은 저장함에 들어간 뒤에 뜬다.
 */
export function StartScreen() {
  return (
    <div className="page start">
      <div className="start__brand">
        <h1 className="start__title">
          <Wordmark />
        </h1>
        <p className="start__desc">{APP_DESCRIPTION}</p>
      </div>
      <section className="card start__card" aria-label="로그인">
        <StartLogin />
      </section>
    </div>
  );
}
