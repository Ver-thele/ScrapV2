"use client";

import { useCallback, useEffect, useState } from "react";
import type {
  InstalledApp,
  PermissionKind,
  Permissions,
  WatchSettings,
} from "@/domain/native";
import { getNativeClient } from "@/lib/nativeBridge";
import { AppPicker } from "@/components/AppPicker";

const PERMISSION_ROWS: { kind: PermissionKind; label: string; why: string }[] =
  [
    {
      kind: "media",
      label: "사진 접근",
      why: "새 스크린샷을 찾으려면 '모두 허용'이 필요해요.",
    },
    {
      kind: "usage",
      label: "사용 정보 접근",
      why: "어느 앱에서 찍었는지 알려면 필요해요.",
    },
    {
      kind: "notifications",
      label: "알림",
      why: "담을지 묻고 결과를 알려 드려요.",
    },
  ];

function granted(p: Permissions, kind: PermissionKind): boolean {
  return kind === "media" ? p.media === "granted" : p[kind];
}

/**
 * SPEC §14.2 SHOT-4·5 안드로이드 앱 설정의 '스크린샷 자동 담기' 카드.
 * 상태는 모두 앱(브리지)이 가지고 있고, 이 카드는 보여 주고 바꾸기만 한다.
 */
export function ScreenshotWatchCard() {
  const [perms, setPerms] = useState<Permissions | null>(null);
  const [settings, setSettings] = useState<WatchSettings | null>(null);
  const [apps, setApps] = useState<InstalledApp[] | null>(null);
  const [picking, setPicking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [unavailable, setUnavailable] = useState(false);

  const refreshPermissions = useCallback(async () => {
    const native = getNativeClient();
    if (!native) return;
    try {
      setPerms(await native.call("getPermissions", {}));
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);

  useEffect(() => {
    const native = getNativeClient();
    if (!native) {
      setUnavailable(true);
      return;
    }
    Promise.all([
      native.call("getPermissions", {}),
      native.call("getWatchSettings", {}),
      native.call("listApps", {}),
    ])
      .then(([p, s, a]) => {
        setPerms(p);
        setSettings(s);
        setApps(a.apps);
      })
      .catch((e: Error) => setError(e.message));
    // 시스템 설정 화면(사용 정보 접근 등)에서 돌아오면 권한을 다시 읽는다
    const onVisible = () => {
      if (document.visibilityState === "visible") void refreshPermissions();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [refreshPermissions]);

  async function save(next: WatchSettings) {
    const native = getNativeClient();
    if (!native) return;
    setSettings(next);
    setError(null);
    try {
      setSettings(await native.call("setWatchSettings", next));
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function ask(kind: PermissionKind) {
    const native = getNativeClient();
    if (!native) return;
    try {
      setPerms(await native.call("requestPermission", { kind }));
    } catch (e) {
      setError((e as Error).message);
    }
  }

  const labels = new Map((apps ?? []).map((a) => [a.packageName, a] as const));
  const missing = perms
    ? PERMISSION_ROWS.filter((r) => !granted(perms, r.kind))
    : [];

  return (
    <section id="screenshot-watch" className="card" aria-labelledby="watch-title">
      <h2 id="watch-title" className="card__title">
        스크린샷 자동 담기
      </h2>
      <p className="card__desc">
        고른 쇼핑 앱에서 스크린샷을 찍으면 저장함에 담아요. 다른 앱에서 찍은
        스크린샷은 보지 않아요.
      </p>

      {unavailable ? (
        <p className="card__desc">앱을 업데이트하면 쓸 수 있어요.</p>
      ) : !settings || !perms ? (
        <p className="card__desc" aria-live="polite">
          불러오는 중이에요…
        </p>
      ) : (
        <>
          <label className="switch-row">
            <span>켜기</span>
            <input
              type="checkbox"
              role="switch"
              className="switch"
              checked={settings.enabled}
              onChange={(e) =>
                void save({ ...settings, enabled: e.target.checked })
              }
            />
          </label>

          {settings.enabled && missing.length > 0 ? (
            <ul className="perm-list">
              {missing.map((r) => (
                <li key={r.kind} className="perm-row">
                  <span>
                    <strong>{r.label}</strong>
                    <span className="perm-row__why">
                      {r.kind === "media" && perms.media === "partial"
                        ? "지금은 '일부만 허용'이에요. "
                        : ""}
                      {r.why}
                    </span>
                  </span>
                  <button
                    type="button"
                    className="btn btn--primary"
                    onClick={() => void ask(r.kind)}
                  >
                    허용하기
                  </button>
                </li>
              ))}
            </ul>
          ) : null}

          <fieldset className="mode-group" disabled={!settings.enabled}>
            <legend className="field-label">찍은 뒤에</legend>
            <label className="mode-option">
              <input
                type="radio"
                name="watch-mode"
                checked={settings.mode === "ask"}
                onChange={() => void save({ ...settings, mode: "ask" })}
              />
              <span>
                알림으로 물어보기
                <span className="mode-option__desc">
                  [담기]를 눌러야 올려요.
                </span>
              </span>
            </label>
            <label className="mode-option">
              <input
                type="radio"
                name="watch-mode"
                checked={settings.mode === "auto"}
                onChange={() => void save({ ...settings, mode: "auto" })}
              />
              <span>
                바로 올리기
                <span className="mode-option__desc">
                  결과 알림에서 [되돌리기]로 휴지통에 보낼 수 있어요.
                </span>
              </span>
            </label>
          </fieldset>

          <hr className="card__divider" />
          <div className="watch-apps">
            <span className="field-label">
              감시할 앱 {settings.packages.length}개
            </span>
            {settings.packages.length > 0 ? (
              <ul className="chosen-apps">
                {settings.packages.map((p) => {
                  const a = labels.get(p);
                  return (
                    <li key={p} className="chosen-apps__item">
                      {a?.icon ? (
                        // eslint-disable-next-line @next/next/no-img-element -- 앱이 준 data URL 아이콘
                        <img
                          className="app-row__icon"
                          src={a.icon}
                          alt=""
                          width={28}
                          height={28}
                        />
                      ) : null}
                      <span>{a?.label ?? p}</span>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="card__desc">아직 고른 앱이 없어요.</p>
            )}
            <div className="card__actions">
              <button
                type="button"
                className="btn"
                onClick={() => setPicking((v) => !v)}
                aria-expanded={picking}
              >
                {picking ? "다 골랐어요" : "앱 고르기"}
              </button>
            </div>
            {picking && apps ? (
              <AppPicker
                apps={apps}
                selected={settings.packages}
                onChange={(packages) => void save({ ...settings, packages })}
              />
            ) : null}
          </div>
        </>
      )}
      {error ? (
        <p className="form-error" role="alert">
          {error}
        </p>
      ) : null}
    </section>
  );
}
