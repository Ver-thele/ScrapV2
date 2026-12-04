import type { Metadata } from "next";
import { CopyButton } from "@/components/CopyButton";
import { extractorMode, getEnv } from "@/lib/env";
import { getDeviceId } from "@/server/currentDevice";

export const metadata: Metadata = { title: "설정 · 스크랩" };
export const dynamic = "force-dynamic";

/** SPEC §8.8 설정. S0은 내 기기 코드와 데모 모드 표시만(이어 쓰기·단축어 카드는 S4). */
export default async function SettingsPage() {
  const code = await getDeviceId();
  const mode = extractorMode(getEnv());

  return (
    <div className="page">
      <h1 className="page__title">설정</h1>

      <section className="card" aria-labelledby="device-code-title">
        <h2 id="device-code-title" className="card__title">
          내 기기 코드
        </h2>
        <p className="card__desc">
          로그인 대신 이 코드로 내 저장함을 구분해요. 비밀번호처럼 다뤄 주시고, 다른 사람에게 보내지 마세요.
        </p>
        <div className="code-row">
          <code className="code-value">{code}</code>
          <CopyButton value={code} />
        </div>
      </section>

      <section className="card" aria-labelledby="mode-title">
        <h2 id="mode-title" className="card__title">
          분석 모드{" "}
          {mode === "mock" ? <span className="pill">데모 모드</span> : <span className="pill">실제 분석</span>}
        </h2>
        <p className="card__desc">
          {mode === "mock"
            ? "데모 모드예요. 담은 상품의 정보가 실제 쇼핑몰 대신 예시 데이터로 채워져요."
            : "링크와 스크린샷을 실제로 분석해서 상품 정보를 채워요."}
        </p>
      </section>
    </div>
  );
}
