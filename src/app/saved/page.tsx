import type { Metadata } from "next";
import { SavedView } from "@/components/SavedView";
import { extractorMode, getEnv } from "@/lib/env";
import { getDeviceId } from "@/server/currentDevice";
import { getProductService } from "@/server/products";

export const metadata: Metadata = { title: "저장함 · 스크랩" };
export const dynamic = "force-dynamic";

/** SPEC §8.1 저장함(첫 화면). 폴더 목록 + 하단 입력창. */
export default async function SavedPage() {
  const deviceId = await getDeviceId();
  const products = await getProductService().list(deviceId);
  return <SavedView folder={null} initialProducts={products} demo={extractorMode(getEnv()) === "mock"} />;
}
