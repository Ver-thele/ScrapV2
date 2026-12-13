import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { AppShell } from "@/components/AppShell";
import RegisterSW from "@/components/RegisterSW";
import { touchCurrentDevice } from "@/server/currentDevice";
import "@/styles/tokens.css";
import "./globals.css";
import "@/styles/saved.css";
import "@/styles/alerts.css";
import "@/styles/native.css";

const pretendard = localFont({
  src: "../../node_modules/pretendard/dist/web/variable/woff2/PretendardVariable.woff2",
  variable: "--font-pretendard",
  weight: "45 920",
  display: "swap",
});

export const metadata: Metadata = {
  title: "스크랩",
  description: "찜한 옷을 한곳에 모으고, 살지 말지 정하게 도와줘요.",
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
