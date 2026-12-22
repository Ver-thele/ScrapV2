/** 인라인 SVG 아이콘. 색은 currentColor라 부모의 토큰 색을 따른다. */
type IconProps = { size?: number };

function Svg({ size = 24, children }: IconProps & { children: React.ReactNode }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {children}
    </svg>
  );
}

export function HeartIcon(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M12 20.5s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.6a4.3 4.3 0 0 1 7.5 2.7c0 5.6-7.5 10.2-7.5 10.2Z" />
    </Svg>
  );
}

export function BellIcon(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M6 9a6 6 0 1 1 12 0c0 6 2.5 7.5 2.5 7.5h-17S6 15 6 9Z" />
      <path d="M10 20a2 2 0 0 0 4 0" />
    </Svg>
  );
}

/** '뭐 사지?' 탭. */
export function BagIcon(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M5 8h14l-1 12.5H6L5 8Z" />
      <path d="M9 10V6.5a3 3 0 0 1 6 0V10" />
    </Svg>
  );
}

export function CardsIcon(p: IconProps) {
  return (
    <Svg {...p}>
      <rect x="6" y="3" width="12" height="16" rx="3" />
      <path d="M3.5 7.5v10A3.5 3.5 0 0 0 7 21h8" />
    </Svg>
  );
}

export function GearIcon(p: IconProps) {
  return (
    <Svg {...p}>
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z" />
    </Svg>
  );
}

export function ClipIcon(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="m21 11.5-8.6 8.6a5.5 5.5 0 0 1-7.8-7.8l8.6-8.6a3.7 3.7 0 0 1 5.2 5.2l-8.6 8.6a1.8 1.8 0 0 1-2.6-2.6l7.9-7.9" />
    </Svg>
  );
}

export function SendIcon(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M12 19V5" />
      <path d="m5 12 7-7 7 7" />
    </Svg>
  );
}

export function ArrowDownIcon(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M12 5v14" />
      <path d="m19 12-7 7-7-7" />
    </Svg>
  );
}

export function XIcon(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M18 6 6 18" />
      <path d="m6 6 12 12" />
    </Svg>
  );
}

export function ChevronLeftIcon(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="m15 18-6-6 6-6" />
    </Svg>
  );
}

export function RefreshIcon(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M20 11a8 8 0 0 0-14.7-4.3L4 8" />
      <path d="M4 3v5h5" />
      <path d="M4 13a8 8 0 0 0 14.7 4.3L20 16" />
      <path d="M20 21v-5h-5" />
    </Svg>
  );
}

export function CalendarIcon(p: IconProps) {
  return (
    <Svg {...p}>
      <rect x="3.5" y="5" width="17" height="15.5" rx="3" />
      <path d="M3.5 10h17" />
      <path d="M8 3v4" />
      <path d="M16 3v4" />
    </Svg>
  );
}

export function TrashIcon(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M4 7h16" />
      <path d="M9 7V4.5h6V7" />
      <path d="M6 7l1 13h10l1-13" />
    </Svg>
  );
}

export function HangerIcon(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M10 7.5a2 2 0 1 1 2 2v2" />
      <path d="M12 11.5 3.5 17.5a1 1 0 0 0 .6 1.8h15.8a1 1 0 0 0 .6-1.8Z" />
    </Svg>
  );
}

export function StarIcon({ filled, ...p }: IconProps & { filled?: boolean }) {
  return (
    <Svg {...p}>
      <path
        fill={filled ? "currentColor" : "none"}
        d="m12 3.2 2.6 5.5 6 .8-4.4 4.2 1.1 6-5.3-2.9-5.3 2.9 1.1-6L3.4 9.5l6-.8L12 3.2Z"
      />
    </Svg>
  );
}

export function UndoIcon(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M9 14 4 9l5-5" />
      <path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" />
    </Svg>
  );
}

/* ── 대분류 기본 그림(사진 없는 상품). 색 없이 무채색 면 위에 선 아이콘만 ── */
export function ShoeIcon(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M3 16.5V9l4 1.5 3-3 3.5 4 5 1.5A3 3 0 0 1 21 16v.5H3Z" />
      <path d="M3 19.5h18" />
    </Svg>
  );
}

export function GemIcon(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M6 4h12l3 5-9 11L3 9l3-5Z" />
      <path d="M3 9h18M9 4l3 16M15 4l-3 16" />
    </Svg>
  );
}

export function BottleIcon(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M10 3h4v4h-4z" />
      <path d="M8.5 7h7A1.5 1.5 0 0 1 17 8.5V20a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V8.5A1.5 1.5 0 0 1 8.5 7Z" />
      <path d="M7 12h10" />
    </Svg>
  );
}

export function CupIcon(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M5 8h12v6a5 5 0 0 1-5 5h-2a5 5 0 0 1-5-5V8Z" />
      <path d="M17 10h1.5a2.5 2.5 0 0 1 0 5H17" />
      <path d="M9 3v2M13 3v2" />
    </Svg>
  );
}

export function DeviceIcon(p: IconProps) {
  return (
    <Svg {...p}>
      <rect x="3" y="5" width="18" height="12" rx="1" />
      <path d="M8 20h8M12 17v3" />
    </Svg>
  );
}

export function LampIcon(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M8 3h8l3 8H5l3-8Z" />
      <path d="M12 11v8M8 20.5h8" />
    </Svg>
  );
}

export function TentIcon(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M12 4 3 20h18L12 4Z" />
      <path d="m12 4 0 16M9.5 20 12 14l2.5 6" />
    </Svg>
  );
}

/** M8 반려동물 대분류(사진 없는 상품 자리). */
export function PawIcon(p: IconProps) {
  return (
    <Svg {...p}>
      <circle cx="6" cy="10" r="1.8" />
      <circle cx="10" cy="5.8" r="1.8" />
      <circle cx="14" cy="5.8" r="1.8" />
      <circle cx="18" cy="10" r="1.8" />
      <path d="M12 12c-2.8 0-5 3.2-5 5.4 0 1.6 1.3 2.6 2.8 2.6.9 0 1.5-.4 2.2-.4s1.3.4 2.2.4c1.5 0 2.8-1 2.8-2.6 0-2.2-2.2-5.4-5-5.4Z" />
    </Svg>
  );
}

/** M8 유아·출산 대분류(사진 없는 상품 자리). 젖병. */
export function BabyBottleIcon(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M10.5 5V3.8a1.5 1.5 0 0 1 3 0V5" />
      <rect x="8" y="5" width="8" height="2.5" rx="1" />
      <path d="M9 7.5v11.5a2 2 0 0 0 2 2h2a2 2 0 0 0 2-2V7.5" />
      <path d="M12.5 11.5H15M12.5 14.5H15" />
    </Svg>
  );
}

export function BoxIcon(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M3.5 7.5 12 3l8.5 4.5v9L12 21l-8.5-4.5v-9Z" />
      <path d="M3.5 7.5 12 12l8.5-4.5M12 12v9" />
    </Svg>
  );
}

/** 카드 ⋯ 메뉴(CARD-6). */
export function MoreIcon(p: IconProps) {
  return (
    <Svg {...p}>
      <circle cx="5" cy="12" r="1" />
      <circle cx="12" cy="12" r="1" />
      <circle cx="19" cy="12" r="1" />
    </Svg>
  );
}

export function ExternalIcon(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M14 4h6v6" />
      <path d="M20 4l-9 9" />
      <path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" />
    </Svg>
  );
}

/** 사용법(GUIDE-1). 원 안의 물음표. */
export function HelpIcon(p: IconProps) {
  return (
    <Svg {...p}>
      <circle cx="12" cy="12" r="9" />
      <path d="M9.6 9.3a2.5 2.5 0 0 1 4.8.9c0 1.7-2.4 2.2-2.4 3.8" />
      <path d="M12 17h.01" />
    </Svg>
  );
}

/** 링크 넣기·바꾸기(CARD-7). 이어진 사슬 고리. */
export function LinkIcon(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" />
      <path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />
    </Svg>
  );
}
