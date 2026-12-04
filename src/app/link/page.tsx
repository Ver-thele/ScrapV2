import type { Metadata } from "next";
import { LinkConfirm } from "@/components/LinkDevice";

export const metadata: Metadata = { title: "이어 쓰기 · 스크랩", robots: { index: false } };

/** SPEC §4 이어 쓰기(/link#<코드>). 해시는 브라우저에서만 읽는다(서버 로그에 코드를 남기지 않으려고). */
export default function LinkPage() {
  return (
    <div className="page">
      <LinkConfirm />
    </div>
  );
}
