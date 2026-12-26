"use client";

import { Analytics, type BeforeSendEvent } from "@vercel/analytics/next";

/**
 * SPEC §8.12 LOG-1 접속(Vercel Web Analytics). 주소의 쿼리·해시는 지우고 경로만 보낸다:
 * 재설정 메일 링크(#token_hash=…)나 공유 결과(?shared=…) 같은 값을 외부 도구에 남기지 않는다.
 */
export function stripUrl(event: BeforeSendEvent): BeforeSendEvent {
  const u = new URL(event.url);
  return { ...event, url: u.origin + u.pathname };
}

export function WebAnalytics() {
  return <Analytics beforeSend={stripUrl} />;
}
