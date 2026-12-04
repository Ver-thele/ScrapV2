"use client";

import { useEffect, useState } from "react";

/**
 * SPEC §7.1: 휴대폰 키보드가 올라오면 입력창도 같이 올라간다.
 * visualViewport가 줄어든 만큼(= 키보드 높이)을 px로 돌려준다. 키보드가 없으면 0.
 */
export function useKeyboardInset(): number {
  const [inset, setInset] = useState(0);

  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    let frame = 0;
    const update = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const hidden = window.innerHeight - vv.height - vv.offsetTop;
        // 주소창이 접히는 정도의 작은 변화는 무시한다
        setInset(hidden > 80 ? Math.round(hidden) : 0);
      });
    };
    update();
    vv.addEventListener("resize", update);
    vv.addEventListener("scroll", update);
    return () => {
      cancelAnimationFrame(frame);
      vv.removeEventListener("resize", update);
      vv.removeEventListener("scroll", update);
    };
  }, []);

  return inset;
}
