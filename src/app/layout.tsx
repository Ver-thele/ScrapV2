import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { headers } from "next/headers";
import { AppShell } from "@/components/AppShell";
import { APP_DESCRIPTION, APP_NAME } from "@/lib/brand";
import { getEnv } from "@/lib/env";
import { isAndroidAppUserAgent } from "@/lib/nativeApp";
import RegisterSW from "@/components/RegisterSW";
import { WebAnalytics } from "@/components/WebAnalytics";
import { getIosShortcutUrl } from "@/server/appSettings";
import { touchCurrentDevice } from "@/server/currentDevice";
import "@/styles/tokens.css";
import "./globals.css";
import "@/styles/saved.css";
import "@/styles/alerts.css";
import "@/styles/native.css";
import "@/styles/onboarding.css";
import "@/styles/auth.css";
import "@/styles/install.css";
import "@/styles/guide.css";

const pretendard = localFont({
  src: "../../node_modules/pretendard/dist/web/variable/woff2/PretendardVariable.woff2",
  variable: "--font-pretendard",
  weight: "45 920",
  display: "swap",
});

export const metadata: Metadata = {
  title: APP_NAME,
  applicationName: APP_NAME,
  description: APP_DESCRIPTION,
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // SPEC §4: 처음 보는 기기면 devices 행을 만든다(아무 화면이나 열면 생긴다).
  await touchCurrentDevice();
  // INS: 설치 안내 모달이 쓰는 값(단축어 링크는 1분 기억, APK 주소는 env)과 앱 안인지(UA)
  const shortcutUrl = await getIosShortcutUrl();
  const apkUrl = getEnv().NEXT_PUBLIC_ANDROID_APK_URL;
  const inApp = isAndroidAppUserAgent((await headers()).get("user-agent"));

  return (
    <html lang="ko" className={pretendard.variable}>
      <body>
        <RegisterSW />
        <AppShell shortcutUrl={shortcutUrl} apkUrl={apkUrl} inApp={inApp}>
          {children}
        </AppShell>
        {/* LOG-1 접속 지표(Vercel Web Analytics, 경로만) */}
        <WebAnalytics />
      </body>
    </html>
  );
}
