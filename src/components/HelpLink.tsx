import Link from "next/link";
import { HelpIcon } from "./icons";

/** §8.11 GUIDE-1 휴대폰(640px 이하)에서 화면 오른쪽 위에 뜨는 사용법 버튼. 데스크톱에서는 CSS로 숨긴다(사이드바 메뉴가 있다). */
export function HelpLink() {
  return (
    <Link className="help-link" href="/guide" aria-label="사용법">
      <HelpIcon size={22} />
    </Link>
  );
}
