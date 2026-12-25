import type { Metadata } from "next";
import { headers } from "next/headers";
import { GuideView } from "@/components/GuideView";
import { APP_NAME } from "@/lib/brand";
import { guideSteps } from "@/lib/guide";
import { isAndroidAppUserAgent } from "@/lib/nativeApp";

export const metadata: Metadata = { title: `사용법 · ${APP_NAME}` };

/** §8.11 GUIDE 사용법. 안드로이드 앱 안(UA ScrapAndroid/)이면 담는 법을 앱 기준으로 보여 준다. */
export default async function GuidePage() {
  const inApp = isAndroidAppUserAgent((await headers()).get("user-agent"));
  return (
    <div className="page">
      <h1 className="page__title">사용법</h1>
      <GuideView steps={guideSteps(inApp)} />
    </div>
  );
}
