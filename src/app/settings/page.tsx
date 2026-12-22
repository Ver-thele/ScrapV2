import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { CopyButton } from "@/components/CopyButton";
import { InstallGuideButton } from "@/components/install/InstallGuideButton";
import { ReplayOnboardingButton } from "@/components/Onboarding";
import { ScreenshotWatchCard } from "@/components/ScreenshotWatchCard";
import { APP_NAME } from "@/lib/brand";
import { isAndroidAppUserAgent } from "@/lib/nativeApp";
import { TRASH_DAYS } from "@/lib/trash";
import { getDeviceId } from "@/server/currentDevice";

export const metadata: Metadata = { title: `설정 · ${APP_NAME}` };
export const dynamic = "force-dynamic";

/**
 * SPEC §8.8 SET-1 설정: (앱 안) 스크린샷 자동 담기, 아이폰 단축어 카드(§7.3), 안드로이드 앱 받기(§14),
 * 사용법 다시 보기(ONB), 휴지통 바로가기. 기기 코드는 단축어 카드의 [코드 복사]에만 있다(글자로 보여 주지 않는다, SPEC §4).
 * 두 카드의 [설치 안내 보기]는 사이드바와 같은 단계 모달(INS)을 연다. 크롬 웹앱 설치는 안드로이드 모달 안에 있다(INS-7).
 * 안드로이드 앱 안(UA ScrapAndroid/)이면 앱 받기 대신 스크린샷 자동 담기 카드(SHOT-5)를 보여 준다.
 */
export default async function SettingsPage() {
  const code = await getDeviceId();
  const inApp = isAndroidAppUserAgent((await headers()).get("user-agent"));

  return (
    <div className="page">
      <h1 className="page__title">설정</h1>

      {inApp ? <ScreenshotWatchCard /> : null}

      <section className="card" aria-labelledby="ios-title">
        <h2 id="ios-title" className="card__title">
          아이폰 단축어
        </h2>
        <p className="card__desc">
          사파리·쇼핑 앱의 공유 메뉴에서 “찜에 담기”로 바로 담아요.
        </p>
        <div className="card__actions">
          <InstallGuideButton platform="ios" />
          <CopyButton value={code} label="코드 복사" />
        </div>
      </section>

      {inApp ? null : (
        <section className="card" aria-labelledby="android-app-title">
          <h2 id="android-app-title" className="card__title">
            안드로이드 앱 받기
          </h2>
          <p className="card__desc">
            앱에서는 쿠팡·네이버 상품도 담을 수 있어요. 쇼핑 앱에서 찍은
            스크린샷도 바로 담아요.
          </p>
          <div className="card__actions">
            <InstallGuideButton platform="android" />
          </div>
        </section>
      )}

      <section className="card" aria-labelledby="guide-title">
        <h2 id="guide-title" className="card__title">
          사용법
        </h2>
        <p className="card__desc">처음 열었을 때 본 안내를 다시 볼 수 있어요.</p>
        <div className="card__actions">
          <ReplayOnboardingButton />
        </div>
      </section>

      <section className="card" aria-labelledby="trash-title">
        <h2 id="trash-title" className="card__title">
          휴지통
        </h2>
        <p className="card__desc">
          삭제한 상품은 {TRASH_DAYS}일 동안 휴지통에 있어요.
        </p>
        <div className="card__actions">
          <Link className="btn" href="/trash">
            휴지통 열기
          </Link>
        </div>
      </section>
    </div>
  );
}
