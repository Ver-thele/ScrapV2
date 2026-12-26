import type { Metadata } from "next";
import { SavedView } from "@/components/SavedView";
import { APP_NAME } from "@/lib/brand";
import { extractorMode, getEnv } from "@/lib/env";
import { getIosShortcutUrl } from "@/server/appSettings";
import { getDeviceId } from "@/server/currentDevice";
import { getProductService } from "@/server/products";

export const metadata: Metadata = { title: `저장함 · ${APP_NAME}` };
export const dynamic = "force-dynamic";

/** SPEC §8.1 저장함(첫 화면). 폴더 목록(무조건 살 것·휴지통 항목 포함) + 하단 입력창. 조회할 때 휴지통을 지연 정리한다(TR-4). */
export default async function SavedPage() {
  const deviceId = await getDeviceId();
  const { products, trashCount } = await getProductService().overview(deviceId);
  const env = getEnv();
  return (
    <SavedView
      folder={null}
      initialProducts={products}
      trashCount={trashCount}
      demo={extractorMode(env) === "mock"}
      iosShortcutUrl={await getIosShortcutUrl()}
    />
  );
}
