import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { CopyButton } from "@/components/CopyButton";
import { ReplayOnboardingButton } from "@/components/Onboarding";
import { LogoutButton } from "@/components/AuthForms";
import { ScreenshotWatchCard } from "@/components/ScreenshotWatchCard";
import { APP_NAME } from "@/lib/brand";
import { isAndroidAppUserAgent } from "@/lib/nativeApp";
import { getEnv } from "@/lib/env";
import { TRASH_DAYS } from "@/lib/trash";
import { getIosShortcutUrl } from "@/server/appSettings";
import { getAccountService } from "@/server/auth";
import { getDeviceId } from "@/server/currentDevice";

export const metadata: Metadata = { title: `설정 · ${APP_NAME}` };
export const dynamic = "force-dynamic";

/**
 * SPEC §8.8 SET-1 설정: 계정(§4.1, 선택), (앱 안) 스크린샷 자동 담기, 아이폰 단축어 카드(§7.3), 안드로이드 앱 받기(§14)·설치 안내(§7.2),
 * 사용법 다시 보기(ONB), 휴지통 바로가기. 기기 코드는 단축어 카드의 [코드 복사]에만 있다(글자로 보여 주지 않는다, SPEC §4).
 * 안드로이드 앱 안(UA ScrapAndroid/)이면 설치 안내 대신 스크린샷 자동 담기 카드(SHOT-5)를 보여 준다.
 */
export default async function SettingsPage() {
  const code = await getDeviceId();
  const env = getEnv();
  const shortcutUrl = await getIosShortcutUrl();
  const apkUrl = env.NEXT_PUBLIC_ANDROID_APK_URL;
  const inApp = isAndroidAppUserAgent((await headers()).get("user-agent"));
  const account = await getAccountService().status(code);

  return (
    <div className="page">
      <h1 className="page__title">설정</h1>

      <section className="card" aria-labelledby="account-title">
        <h2 id="account-title" className="card__title">
          계정
        </h2>
        {account.signedIn ? (
          <>
            <p className="card__desc">로그인했어요. 다른 기기에서도 이 계정으로 로그인하면 같은 저장함을 써요.</p>
            {account.email ? <p className="account-email">{account.email}</p> : null}
            <div className="card__actions">
              <LogoutButton />
            </div>
          </>
        ) : (
          <>
            <p className="card__desc">
              {account.mergedAway
                ? "이 기기에서 쓰던 저장함은 계정으로 옮겨졌어요. 로그인하면 다시 보여요."
                : "로그인하지 않아도 쓸 수 있어요. 로그인하면 휴대폰과 컴퓨터에서 같은 저장함을 쓰고, 이 기기에 담아 둔 상품은 계정 저장함으로 합쳐져요."}
            </p>
            <div className="card__actions">
              <Link className="btn btn--primary" href="/login">
                로그인
              </Link>
              <Link className="btn" href="/signup">
                회원가입
              </Link>
            </div>
          </>
        )}
      </section>

      {inApp ? <ScreenshotWatchCard /> : null}

      <section className="card" aria-labelledby="ios-title">
        <h2 id="ios-title" className="card__title">
          아이폰 단축어
        </h2>
        <p className="card__desc">
          사파리·쇼핑 앱의 공유 메뉴에서 바로 담을 수 있어요.
        </p>
        <ol className="steps">
          <li>
            <span>기기 코드를 복사해요.</span>
            <div className="code-row">
              <CopyButton value={code} label="코드 복사" />
            </div>
          </li>
          <li>
            <span>단축어를 받아요.</span>
            <div className="code-row">
              {shortcutUrl ? (
                <a
                  className="btn btn--primary"
                  href={shortcutUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  단축어 받기
                </a>
              ) : (
                <span className="pill">준비 중이에요</span>
              )}
            </div>
          </li>
          <li>단축어를 추가할 때 묻는 칸에 방금 복사한 코드를 붙여넣으세요.</li>
          <li>쇼핑 앱이나 사파리에서 공유 → “찜에 담기”를 누르면 담겨요.</li>
        </ol>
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
            {apkUrl ? (
              <a
                className="btn btn--primary"
                href={apkUrl}
                rel="noopener noreferrer"
              >
                앱 받기
              </a>
            ) : (
              <span className="pill">준비 중이에요</span>
            )}
          </div>
        </section>
      )}

      {inApp ? null : (
        <section className="card" aria-labelledby="android-title">
          <h2 id="android-title" className="card__title">
            안드로이드 설치 안내
          </h2>
          <ol className="steps">
            <li>크롬으로 이 주소를 열어요.</li>
            <li>
              오른쪽 위 ⋮ 메뉴에서 “앱 설치”(또는 “홈 화면에 추가”)를 눌러요.
            </li>
            <li>
              쇼핑 앱에서 상품을 공유하고 목록에서 “Team 2 MVP”를 골라요.
            </li>
          </ol>
          <p className="card__desc">
            삼성 인터넷에서는 공유 목록에 “Team 2 MVP”가 안 떠요. 크롬으로 설치해
            주세요.
          </p>
        </section>
      )}

      <section className="card" aria-labelledby="guide-title">
        <h2 id="guide-title" className="card__title">
          사용법
        </h2>
        <p className="card__desc">기능별 사용법을 자세히 보거나, 처음 열었을 때 본 안내를 다시 볼 수 있어요.</p>
        <div className="card__actions">
          <Link className="btn" href="/guide">
            사용법 보기
          </Link>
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
