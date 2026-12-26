import type { InstallArt as ArtKind } from "@/lib/installGuide";
import { APP_NAME } from "@/lib/brand";
import { MARK_PATH, MARK_VIEWBOX } from "@/lib/brandMark";

/**
 * INS 단계 그림: 단순화한 폰 화면. 실제 OS 화면을 흉내 내지 않고 "어디를 누르는지"만 보여 준다.
 * 색은 토큰 변수만 쓰므로 다크 모드가 저절로 맞는다. 누를 곳은 install-art__hl(파란 테두리)로 표시한다.
 */
export function InstallArt({ art }: { art: ArtKind }) {
  return (
    <svg className="install-art" viewBox="0 0 200 180" aria-hidden="true" focusable="false">
      <Phone />
      {SCENES[art]()}
    </svg>
  );
}

// 폰 화면 안쪽: x 58~142, y 22~180(아래는 잘린 모양)
const L = 58;
const W = 84;
const CX = 100;

function Phone() {
  return (
    <>
      <rect x={48} y={6} width={104} height={200} rx={18} fill="var(--surface)" stroke="var(--line)" strokeWidth={2} />
      <rect x={88} y={12} width={24} height={4} rx={2} fill="var(--line)" />
    </>
  );
}

function Bar({ x = L + 8, y, w, fill = "var(--line)" }: { x?: number; y: number; w: number; fill?: string }) {
  return <rect x={x} y={y} width={w} height={5} rx={2.5} fill={fill} />;
}

function Label({ x = CX, y, children, fill = "var(--sub)", size = 8, weight = 600, anchor = "middle" }: {
  x?: number;
  y: number;
  children: string;
  fill?: string;
  size?: number;
  weight?: number;
  anchor?: "start" | "middle" | "end";
}) {
  return (
    <text x={x} y={y} fill={fill} fontSize={size} fontWeight={weight} textAnchor={anchor} dominantBaseline="middle">
      {children}
    </text>
  );
}

function Btn({ x, y, w, label, primary, hl }: { x: number; y: number; w: number; label: string; primary?: boolean; hl?: boolean }) {
  return (
    <>
      <rect x={x} y={y} width={w} height={16} rx={5} fill={primary ? "var(--primary-strong)" : "var(--bg)"} />
      <Label x={x + w / 2} y={y + 8.5} fill={primary ? "var(--on-primary)" : "var(--sub)"} size={7.5}>
        {label}
      </Label>
      {hl ? <Hl x={x} y={y} w={w} h={16} /> : null}
    </>
  );
}

function Toggle({ x, y, on }: { x: number; y: number; on: boolean }) {
  return (
    <>
      <rect x={x} y={y} width={18} height={10} rx={5} fill={on ? "var(--primary)" : "var(--line)"} />
      <circle cx={on ? x + 13 : x + 5} cy={y + 5} r={3.5} fill="var(--surface)" />
    </>
  );
}

/** 누를 곳 표시 */
function Hl({ x, y, w, h, r = 6 }: { x: number; y: number; w: number; h: number; r?: number }) {
  return <rect className="install-art__hl" x={x - 3} y={y - 3} width={w + 6} height={h + 6} rx={r + 2} fill="none" stroke="var(--primary)" strokeWidth={2} />;
}

/** 뒤 화면을 어둡게 */
function Dim() {
  return <rect x={49} y={7} width={102} height={198} rx={17} fill="var(--text)" opacity={0.12} />;
}

function Dialog({ y, h }: { y: number; h: number }) {
  return <rect x={L + 2} y={y} width={W - 4} height={h} rx={8} fill="var(--surface)" stroke="var(--line)" />;
}

function ListBehind() {
  return (
    <>
      <Bar y={30} w={40} />
      <Bar y={44} w={64} />
      <Bar y={56} w={52} />
      <Bar y={68} w={60} />
    </>
  );
}

/** 우리 앱 아이콘 속 심벌 */
function Mark({ cx, cy, size }: { cx: number; cy: number; size: number }) {
  return (
    <svg x={cx - size / 2} y={cy - size / 2} width={size} height={size} viewBox={MARK_VIEWBOX}>
      <path d={MARK_PATH} fill="var(--on-primary)" />
    </svg>
  );
}

function ShareSheet({ label }: { label: string }) {
  const cells = [0, 1, 2, 3, 4, 5, 6, 7];
  return (
    <>
      <ListBehind />
      <Dim />
      <rect x={49} y={92} width={102} height={113} rx={14} fill="var(--surface)" />
      <Bar x={CX - 12} y={98} w={24} />
      {cells.map((i) => {
        const cx = L + 12 + (i % 4) * 20;
        const cy = 122 + Math.floor(i / 4) * 30;
        const me = i === 5;
        return (
          <g key={i}>
            <circle cx={cx} cy={cy} r={7} fill={me ? "var(--primary)" : "var(--thumb)"} />
            {me ? (
              <Mark cx={cx} cy={cy} size={8} />
            ) : null}
            {me ? <Hl x={cx - 9} y={cy - 9} w={18} h={26} r={6} /> : <Bar x={cx - 6} y={cy + 10} w={12} />}
          </g>
        );
      })}
      <Label x={L + 32} y={162} size={5.5} fill="var(--text)">
        {label}
      </Label>
    </>
  );
}

const SCENES: Record<ArtKind, () => React.ReactNode> = {
  "android-get": () => (
    <>
      <circle cx={CX} cy={64} r={22} fill="var(--primary-weak)" />
      <path d={`M${CX} 52v18m-7-7 7 7 7-7M${CX - 10} 76h20`} stroke="var(--primary)" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" fill="none" />
      <Label y={104} fill="var(--text)" size={9} weight={700}>
        scrap.apk
      </Label>
      <Bar x={CX - 20} y={114} w={40} />
      <Btn x={L + 8} y={136} w={W - 16} label="APK 받기" primary hl />
    </>
  ),
  "android-download": () => (
    <>
      <ListBehind />
      <Dim />
      <Dialog y={78} h={70} />
      <Bar x={L + 10} y={90} w={56} fill="var(--sub)" />
      <Bar x={L + 10} y={102} w={64} />
      <Bar x={L + 10} y={112} w={44} />
      <Btn x={L + 8} y={124} w={30} label="취소" />
      <Btn x={L + 42} y={124} w={34} label="다운로드" primary hl />
    </>
  ),
  "android-source": () => (
    <>
      <Bar y={30} w={48} fill="var(--sub)" />
      <rect x={L + 4} y={46} width={W - 8} height={34} rx={8} fill="var(--bg)" />
      <Label x={L + 11} y={63} anchor="start" fill="var(--text)" size={7}>
        이 출처 허용
      </Label>
      <Toggle x={L + W - 25} y={58} on />
      <Hl x={L + W - 25} y={58} w={18} h={10} r={5} />
      <Bar y={96} w={64} />
      <Bar y={108} w={50} />
    </>
  ),
  "android-protect": () => (
    <>
      <ListBehind />
      <Dim />
      <Dialog y={60} h={96} />
      <path d={`M${CX} 70l11 4v8c0 7-5 11-11 13-6-2-11-6-11-13v-8z`} fill="var(--primary-weak)" stroke="var(--primary)" strokeWidth={1.5} />
      <Bar x={L + 14} y={102} w={56} fill="var(--sub)" />
      <Bar x={L + 14} y={112} w={48} />
      <Label y={128} fill="var(--primary-text)" size={7}>
        세부정보 더보기
      </Label>
      <Label y={144} fill="var(--primary-text)" size={7.5} weight={700}>
        무시하고 설치
      </Label>
      <Hl x={L + 16} y={138} w={W - 32} h={12} r={4} />
    </>
  ),
  "android-share": () => <ShareSheet label={APP_NAME} />,
  "android-watch": () => (
    <>
      <ListBehind />
      <Dim />
      <Dialog y={56} h={104} />
      <rect x={CX - 9} y={64} width={18} height={14} rx={3} fill="var(--primary-weak)" stroke="var(--primary)" strokeWidth={1.5} />
      <Label y={90} fill="var(--text)" size={7.5}>
        사진 접근
      </Label>
      <Btn x={L + 8} y={100} w={W - 16} label="모두 허용" primary hl />
      <Btn x={L + 8} y={120} w={W - 16} label="일부만 허용" />
      <Btn x={L + 8} y={140} w={W - 16} label="허용 안 함" />
    </>
  ),
  "android-usage": () => (
    <>
      <Bar y={30} w={52} fill="var(--sub)" />
      {[0, 1, 2, 3].map((i) => {
        const y = 46 + i * 26;
        const me = i === 1;
        return (
          <g key={i}>
            <circle cx={L + 12} cy={y + 8} r={6} fill={me ? "var(--primary)" : "var(--thumb)"} />
            {me ? <Mark cx={L + 12} cy={y + 8} size={7} /> : null}
            {me ? (
              <Label x={L + 21} y={y + 8} anchor="start" fill="var(--text)" size={6}>
                {APP_NAME}
              </Label>
            ) : (
              <Bar x={L + 22} y={y + 5.5} w={30} />
            )}
            <Toggle x={L + W - 24} y={y + 3} on={me} />
            {me ? <Hl x={L + 4} y={y} w={W - 8} h={16} /> : null}
          </g>
        );
      })}
    </>
  ),
  "ios-open": () => (
    <>
      <rect x={49} y={7} width={102} height={198} rx={17} fill="var(--text)" opacity={0.8} />
      {[
        [70, 50, 1, 1],
        [130, 50, -1, 1],
        [70, 110, 1, -1],
        [130, 110, -1, -1],
      ].map(([x, y, dx, dy], i) => (
        <path key={i} d={`M${x} ${y! + 10 * dy!}V${y}H${x! + 10 * dx!}`} stroke="var(--surface)" strokeWidth={2.5} fill="none" strokeLinecap="round" />
      ))}
      <rect x={82} y={62} width={36} height={36} rx={2} fill="var(--qr-bg)" />
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <rect key={i} x={86 + (i % 3) * 10} y={66 + Math.floor(i / 3) * 18} width={7} height={7} fill="var(--qr-fg)" />
      ))}
      <rect x={L + 6} y={128} width={W - 12} height={18} rx={9} fill="var(--surface)" />
      <Label y={137.5} fill="var(--text)" size={7}>
        Safari에서 열기
      </Label>
      <Hl x={L + 6} y={128} w={W - 12} h={18} r={9} />
    </>
  ),
  "ios-add": () => (
    <>
      <rect x={CX - 22} y={36} width={44} height={44} rx={11} fill="var(--primary)" />
      <path d={`M${CX} 68s-12-7-12-15a6.5 6.5 0 0 1 12-3.5A6.5 6.5 0 0 1 ${CX + 12} 53c0 8-12 15-12 15z`} fill="var(--on-primary)" />
      <Label y={94} fill="var(--text)" size={9} weight={700}>
        찜에 담기
      </Label>
      <Bar x={CX - 26} y={104} w={52} />
      <Btn x={L + 8} y={132} w={W - 16} label="단축어 추가하기" primary hl />
    </>
  ),
  "ios-paste": () => (
    <>
      <Bar y={30} w={56} fill="var(--sub)" />
      <Bar y={42} w={66} />
      <rect x={L + 6} y={62} width={W - 12} height={20} rx={6} fill="var(--bg)" stroke="var(--primary)" />
      <Label x={L + 14} y={72.5} anchor="start" fill="var(--muted)" size={8}>
        •••• ••••
      </Label>
      <rect x={L + 16} y={88} width={40} height={16} rx={5} fill="var(--text)" />
      <Label x={L + 36} y={96.5} fill="var(--surface)" size={7}>
        붙여넣기
      </Label>
      <Hl x={L + 16} y={88} w={40} h={16} />
      <Btn x={L + 8} y={140} w={W - 16} label="단축어 추가" primary />
    </>
  ),
  "ios-allow": () => (
    <>
      <ListBehind />
      <Dim />
      <Dialog y={52} h={110} />
      <Bar x={L + 14} y={64} w={56} fill="var(--sub)" />
      <Bar x={L + 14} y={74} w={48} />
      <Btn x={L + 8} y={92} w={W - 16} label="한 번 허용" />
      <Btn x={L + 8} y={114} w={W - 16} label="항상 허용" primary hl />
      <Btn x={L + 8} y={136} w={W - 16} label="허용 안 함" />
    </>
  ),
  "ios-done": () => (
    <>
      <ListBehind />
      <rect x={L} y={84} width={W} height={34} rx={10} fill="var(--surface)" stroke="var(--line)" />
      <rect x={L + 6} y={92} width={18} height={18} rx={5} fill="var(--primary)" />
      <Label x={L + 30} y={96} anchor="start" fill="var(--text)" size={6.5} weight={700}>
        담았어요
      </Label>
      <Label x={L + 30} y={108} anchor="start" fill="var(--sub)" size={6.5} weight={500}>
        상품명
      </Label>
      <Hl x={L} y={84} w={W} h={34} r={10} />
    </>
  ),
  "chrome-open": () => (
    <>
      <rect x={L + 4} y={26} width={W - 8} height={16} rx={8} fill="var(--bg)" />
      <circle cx={L + 14} cy={34} r={4.5} fill="none" stroke="var(--primary)" strokeWidth={2} />
      <Bar x={L + 24} y={31.5} w={40} />
      <Hl x={L + 4} y={26} w={W - 8} h={16} r={8} />
      <Bar y={58} w={60} />
      <Bar y={70} w={44} />
      <rect x={L + 8} y={86} width={W - 16} height={50} rx={8} fill="var(--thumb)" />
    </>
  ),
  "chrome-menu": () => (
    <>
      <rect x={L + 4} y={26} width={W - 8} height={16} rx={8} fill="var(--bg)" />
      <Label x={L + W - 10} y={34} fill="var(--sub)" size={9} weight={700}>
        ⋮
      </Label>
      <rect x={L + 26} y={46} width={W - 30} height={84} rx={8} fill="var(--surface)" stroke="var(--line)" />
      <Bar x={L + 34} y={58} w={36} />
      <Bar x={L + 34} y={72} w={30} />
      <Label x={L + 34} y={89} anchor="start" fill="var(--text)" size={7.5}>
        앱 설치
      </Label>
      <Hl x={L + 30} y={81} w={W - 38} h={16} r={4} />
      <Bar x={L + 34} y={106} w={32} />
      <Bar x={L + 34} y={118} w={26} />
    </>
  ),
  "chrome-share": () => <ShareSheet label={APP_NAME} />,
};
