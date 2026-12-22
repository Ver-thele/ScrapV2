"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useBadge } from "./AlertsProvider";
import { BagIcon, CardsIcon, GearIcon, HeartIcon, HelpIcon } from "./icons";

type NavItem = {
  href: string;
  label: string;
  icon: React.ReactNode;
  badgeLabel?: (n: number) => string;
  /** 이 경로들도 같은 메뉴로 본다(휴지통은 저장함 안의 화면). */
  alsoActive?: string[];
  /** 데스크톱 사이드바에만 보인다. 휴대폰 탭바는 4칸 그대로이고 대신 화면 위 ? 버튼(HelpLink)을 쓴다(GUIDE-1). */
  desktopOnly?: boolean;
};

/**
 * SPEC §10: 저장함·뭐 사지?·정리·설정 4개 + (데스크톱만) 사용법('뭐 사지?' 경로는 앱 호환을 위해 /alerts 그대로).
 * 배지(NOTI-2)는 AlertsProvider가 /api/alerts로 센다.
 */
export const NAV_ITEMS: NavItem[] = [
  { href: "/saved", label: "저장함", icon: <HeartIcon />, alsoActive: ["/trash"] },
  { href: "/alerts", label: "뭐 사지?", icon: <BagIcon />, badgeLabel: (n) => `새 소식 ${n}개` },
  { href: "/cards", label: "정리", icon: <CardsIcon />, badgeLabel: (n) => `정리할 카드 ${n}개` },
  { href: "/settings", label: "설정", icon: <GearIcon /> },
  { href: "/guide", label: "사용법", icon: <HelpIcon />, desktopOnly: true },
];

export function NavLinks() {
  const pathname = usePathname() ?? "/";
  const badge = useBadge();
  const badges: Partial<Record<string, number>> = { "/alerts": badge.alerts, "/cards": badge.cards };

  return (
    <ul className="nav__list">
      {NAV_ITEMS.map((item) => {
        const active = [item.href, ...(item.alsoActive ?? [])].some((h) => pathname === h || pathname.startsWith(`${h}/`));
        const count = badges[item.href] ?? 0;
        return (
          <li key={item.href} className={item.desktopOnly ? "nav__item--desktop" : undefined}>
            <Link className="nav__link" href={item.href} aria-current={active ? "page" : undefined}>
              {item.icon}
              <span>{item.label}</span>
              {count > 0 && item.badgeLabel ? (
                <span className="nav__badge">
                  <span aria-hidden="true">{count > 99 ? "99+" : count}</span>
                  <span className="visually-hidden">{item.badgeLabel(count)}</span>
                </span>
              ) : null}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
