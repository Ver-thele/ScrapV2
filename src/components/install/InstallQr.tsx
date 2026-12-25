import { encode } from "uqr";

/**
 * INS-5 PC 모달의 QR. 모듈을 path 하나로 그린다. 다크 모드에서도 카메라가 읽도록
 * 색은 테마와 상관없는 --qr-fg/--qr-bg 토큰을 쓴다(밝은 바탕에 어두운 점).
 */
export function InstallQr({ value, size = 168 }: { value: string; size?: number }) {
  const qr = encode(value, { ecc: "M", border: 2 });
  let d = "";
  qr.data.forEach((row, y) =>
    row.forEach((on, x) => {
      if (on) d += `M${x} ${y}h1v1h-1z`;
    }),
  );
  return (
    <svg
      className="install-qr"
      role="img"
      aria-label={`QR 코드: ${value}`}
      width={size}
      height={size}
      viewBox={`0 0 ${qr.size} ${qr.size}`}
      shapeRendering="crispEdges"
    >
      <rect width={qr.size} height={qr.size} fill="var(--qr-bg)" />
      <path d={d} fill="var(--qr-fg)" />
    </svg>
  );
}
