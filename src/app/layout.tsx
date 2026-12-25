import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { AppShell } from "@/components/AppShell";
import { APP_DESCRIPTION, APP_NAME } from "@/lib/brand";
import RegisterSW from "@/components/RegisterSW";
import { touchCurrentDevice } from "@/server/currentDevice";
import "@/styles/tokens.css";
import "./globals.css";
import "@/styles/saved.css";
import "@/styles/alerts.css";
import "@/styles/native.css";
import "@/styles/onboarding.css";
import "@/styles/auth.css";
import "@/styles/guide.css";

const pretendard = localFont({
  src: "../../node_modules/pretendard/dist/web/variable/woff2/PretendardVariable.woff2",
  variable: "--font-pretendard",
  weight: "45 920",
  display: "swap",
});

export const metadata: Metadata = {
  title: APP_NAME,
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

  return (
    <html lang="ko" className={pretendard.variable}>
      <body>
        <RegisterSW />
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
