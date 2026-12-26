import type { Metadata } from "next";
import { TrashView } from "@/components/TrashView";
import { APP_NAME } from "@/lib/brand";
import { getDeviceId } from "@/server/currentDevice";
import { getProductService } from "@/server/products";

export const metadata: Metadata = { title: `휴지통 · ${APP_NAME}` };
export const dynamic = "force-dynamic";

/** SPEC §8.4 휴지통. 최근 삭제 순. 조회할 때 30일 지난 상품은 영구 삭제한다(TR-4). */
export default async function TrashPage() {
  const deviceId = await getDeviceId();
  const products = await getProductService().listTrash(deviceId);
  return <TrashView initialProducts={products} />;
}
