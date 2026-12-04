import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SavedView } from "@/components/SavedView";
import { extractorMode, getEnv } from "@/lib/env";
import { folderFromParam } from "@/lib/productView";
import { getDeviceId } from "@/server/currentDevice";
import { getProductService } from "@/server/products";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ folder: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const main = folderFromParam((await params).folder);
  return { title: main ? `${main} · 스크랩` : "스크랩" };
}

/** SPEC §8.1 폴더 안(SAV-4): 소분류 칩, 무조건 살 것 → 결정 대기 → 최신순. 하단 입력창은 그대로. */
export default async function FolderPage({ params }: Props) {
  const main = folderFromParam((await params).folder);
  if (!main) notFound();
  const deviceId = await getDeviceId();
  const products = await getProductService().list(deviceId);
  return <SavedView folder={main} initialProducts={products} demo={extractorMode(getEnv()) === "mock"} />;
}
