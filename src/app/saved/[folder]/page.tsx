import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SavedView } from "@/components/SavedView";
import { APP_NAME } from "@/lib/brand";
import { extractorMode, getEnv } from "@/lib/env";
import { folderLabel, parseFolder } from "@/lib/productView";
import { getDeviceId } from "@/server/currentDevice";
import { getProductService } from "@/server/products";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ folder: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const folder = parseFolder((await params).folder);
  return { title: folder ? `${folderLabel(folder)} · ${APP_NAME}` : APP_NAME };
}

/**
 * SPEC §8.1 폴더 안(SAV-4): 소분류 칩, 무조건 살 것 → 결정 대기 → 최신순. 하단 입력창은 그대로.
 * /saved/mustbuy는 "무조건 살 것" 폴더(SAV-2), /saved/all은 전체 상품(SAV-1).
 */
export default async function FolderPage({ params }: Props) {
  const folder = parseFolder((await params).folder);
  if (!folder) notFound();
  const deviceId = await getDeviceId();
  const { products, trashCount } = await getProductService().overview(deviceId);
  return (
    <SavedView folder={folder} initialProducts={products} trashCount={trashCount} demo={extractorMode(getEnv()) === "mock"} />
  );
}
