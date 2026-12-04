"use client";

import { useEffect } from "react";

/** 웹앱 설치(홈 화면 추가)를 위해 서비스 워커를 등록한다. https 또는 localhost에서만 동작 */
export default function RegisterSW() {
  useEffect(() => {
    navigator.serviceWorker?.register("/sw.js").catch(() => {});
  }, []);
  return null;
}
