import type { Metadata } from "next";
import { CardsView } from "@/components/CardsView";
import { APP_NAME } from "@/lib/brand";

export const metadata: Metadata = { title: `정리 · ${APP_NAME}` };

/** SPEC §8.7 정리 카드(CLN-1·CLN-2). */
export default function CardsPage() {
  return <CardsView />;
}
