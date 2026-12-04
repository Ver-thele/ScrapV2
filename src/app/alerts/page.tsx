import type { Metadata } from "next";
import { AlertsView } from "@/components/AlertsView";

export const metadata: Metadata = { title: "알림 · 스크랩" };

/** SPEC §8.6 알림 화면(NOTI-1). 데이터는 셸의 AlertsProvider가 /api/alerts로 받는다. */
export default function AlertsPage() {
  return <AlertsView />;
}
