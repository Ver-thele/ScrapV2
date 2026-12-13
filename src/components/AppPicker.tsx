"use client";

import { useMemo, useState } from "react";
import type { InstalledApp } from "@/domain/native";

/**
 * SHOT-5 스크린샷을 감시할 앱 고르기. 쇼핑 앱을 먼저, 그다음 이름 순. 검색은 이름·패키지 둘 다 본다.
 * 목록·아이콘은 앱(브리지 listApps)이 준다.
 */
export function AppPicker({
  apps,
  selected,
  onChange,
}: {
  apps: InstalledApp[];
  selected: string[];
  onChange: (packages: string[]) => void;
}) {
  const [query, setQuery] = useState("");
  const chosen = useMemo(() => new Set(selected), [selected]);
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return apps
      .filter(
        (a) =>
          !q ||
          a.label.toLowerCase().includes(q) ||
          a.packageName.toLowerCase().includes(q),
      )
      .sort(
        (a, b) =>
          Number(b.shopping) - Number(a.shopping) ||
          a.label.localeCompare(b.label, "ko"),
      );
  }, [apps, query]);

  function toggle(pkg: string, on: boolean) {
    const next = new Set(chosen);
    if (on) next.add(pkg);
    else next.delete(pkg);
    onChange([...next]);
  }

  return (
    <div className="app-picker">
      <label className="visually-hidden" htmlFor="app-picker-search">
        앱 이름으로 찾기
      </label>
      <input
        id="app-picker-search"
        className="text-input"
        type="search"
        placeholder="앱 이름으로 찾기"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      {shown.length === 0 ? (
        <p className="card__desc">찾는 앱이 없어요.</p>
      ) : (
        <ul className="app-picker__list">
          {shown.map((a) => (
            <li key={a.packageName}>
              <label className="app-row">
                {a.icon ? (
                  // eslint-disable-next-line @next/next/no-img-element -- 앱이 준 data URL 아이콘
                  <img
                    className="app-row__icon"
                    src={a.icon}
                    alt=""
                    width={36}
                    height={36}
                  />
                ) : (
                  <span
                    className="app-row__icon app-row__icon--blank"
                    aria-hidden
                  />
                )}
                <span className="app-row__label">
                  {a.label}
                  {a.shopping ? (
                    <span className="pill app-row__tag">쇼핑</span>
                  ) : null}
                </span>
                <input
                  type="checkbox"
                  checked={chosen.has(a.packageName)}
                  onChange={(e) => toggle(a.packageName, e.target.checked)}
                />
              </label>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
