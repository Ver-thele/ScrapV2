import type { Metadata } from "next";
import { APP_NAME } from "@/lib/brand";
import { StartScreen } from "@/components/StartScreen";

export const metadata: Metadata = { title: `로그인 · ${APP_NAME}`, robots: { index: false } };

/** SPEC §4.1 로그인(설정의 [로그인]에서 온다). 시작 화면과 같다. */
export default function LoginPage() {
  return <StartScreen />;
}
