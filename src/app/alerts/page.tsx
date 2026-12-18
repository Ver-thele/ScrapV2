import type { Metadata } from "next";
import { AlertsView } from "@/components/AlertsView";

export const metadata: Metadata = { title: "뭐 사지? · Team 2 MVP" };

/** SPEC §8.6 '뭐 사지?' 화면(NOTI-1). 데이터는 셸의 AlertsProvider가 /api/alerts로 받는다. */
export default function AlertsPage() {
  return <AlertsView />;
}
