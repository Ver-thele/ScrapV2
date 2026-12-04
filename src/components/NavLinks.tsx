"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BellIcon, CardsIcon, GearIcon, HeartIcon } from "./icons";

type NavItem = {
  href: string;
  label: string;
  icon: React.ReactNode;
  badgeLabel?: (n: number) => string;
  /** 이 경로들도 같은 메뉴로 본다(휴지통은 저장함 안의 화면). */
  alsoActive?: string[];
};

/** SPEC §10: 저장함·알림·정리·설정 4개. 배지 수는 S3(NOTI-2)에서 채운다. */
const ITEMS: NavItem[] = [
  { href: "/saved", label: "저장함", icon: <HeartIcon />, alsoActive: ["/trash"] },
  { href: "/alerts", label: "알림", icon: <BellIcon />, badgeLabel: (n) => `새 알림 ${n}개` },
  { href: "/cards", label: "정리", icon: <CardsIcon />, badgeLabel: (n) => `정리할 카드 ${n}개` },
  { href: "/settings", label: "설정", icon: <GearIcon /> },
];

export function NavLinks({ badges = {} }: { badges?: Partial<Record<string, number>> }) {
  const pathname = usePathname() ?? "/";

  return (
    <ul className="nav__list">
      {ITEMS.map((item) => {
        const active = [item.href, ...(item.alsoActive ?? [])].some((h) => pathname === h || pathname.startsWith(`${h}/`));
        const count = badges[item.href] ?? 0;
        return (
          <li key={item.href}>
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
