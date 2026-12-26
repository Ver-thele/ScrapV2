import { APP_NAME } from "@/lib/brand";
import { getDeviceId } from "@/server/currentDevice";
import { describeError } from "@/server/http";
import { resolveShare, shareErrorTarget } from "./resolveShare";

export const dynamic = "force-dynamic";
/** SPEC §6: 분석하는 라우트는 Vercel Hobby 최대. */
export const maxDuration = 300;

/** 분석이 끝날 때까지 보여 줄 "업로드 중" 팝업 화면. 색은 src/styles/tokens.css의 값과 같게 맞췄다(이 화면은 앱 밖이라 변수를 못 쓴다). */
const PAGE_HEAD = `<!DOCTYPE html>
<html lang="ko"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#F2F4F6">
<title>업로드 중 · ${APP_NAME}</title>
<style>
  html,body{margin:0;height:100%;background:#F2F4F6;color:#191F28;font-family:"Pretendard Variable",Pretendard,-apple-system,BlinkMacSystemFont,"Apple SD Gothic Neo","Noto Sans KR",sans-serif}
  .dim{position:fixed;inset:0;display:flex;align-items:center;justify-content:center;background:rgba(25,31,40,.35)}
  .pop{width:min(280px,80vw);padding:28px 24px;border-radius:20px;background:#FFFFFF;text-align:center;box-shadow:0 2px 12px rgba(25,31,40,.06)}
  .spin{width:36px;height:36px;margin:0 auto 16px;border:3px solid #EAF0FD;border-top-color:#2F6FED;border-radius:50%;animation:s .9s linear infinite}
  @keyframes s{to{transform:rotate(360deg)}}
  h1{margin:0 0 8px;font-size:18px}
  p{margin:0;font-size:14px;line-height:1.5;color:#636E7B}
</style></head>
<body><div class="dim" role="alertdialog" aria-live="polite" aria-label="업로드 중">
<div class="pop"><div class="spin"></div><h1>업로드 중…</h1>
<p>상품 정보를 읽고 있어요.<br>잠시만 기다려 주세요.</p></div></div>
`;

/**
 * 안드로이드 "공유하기" 대상 (manifest의 share_target, SPEC §7.2). multipart(title, text, url, file).
 * 분석이 수십 초 걸릴 수 있어서, "업로드 중" 화면을 먼저 보내고
 * 처리가 끝나면 같은 응답에 저장함으로 이동하는 스크립트를 이어 보낸다.
 * 이동 주소는 상대 경로(/saved?shared=…)라서 어떤 주소로 열었든 같은 곳으로 돌아온다.
 *
 * 기기는 sid 쿠키로 찾는다. 응답을 스트리밍하기 전에 쿠키부터 읽어 둔다(스트림 안에서는 요청 문맥이 없을 수 있다).
 * 설치된 웹앱의 공유 POST에 쿠키가 실리는지는 실기기 확인 항목이다(SPEC §7.2, docs/CHECKLIST.md).
 */
export async function POST(req: Request) {
  const enc = new TextEncoder();
  const device = getDeviceId();
  device.catch(() => {}); // 아래 스트림에서 처리한다
  const body = new ReadableStream<Uint8Array>({
    async start(controller) {
      controller.enqueue(enc.encode(PAGE_HEAD));
      let target: string;
      try {
        const deviceId = await device;
        target = await resolveShare(deviceId, await req.formData());
      } catch (e) {
        target = shareErrorTarget(describeError(e, "share").message);
      }
      // target은 encodeURIComponent를 거친 값이라 <, " 가 없다
      controller.enqueue(
        enc.encode(`<script>location.replace(${JSON.stringify(target)})</script><noscript><a href="${target}">저장함으로 가기</a></noscript></body></html>`),
      );
      controller.close();
    },
  });
  return new Response(body, {
    headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store, no-transform", "x-accel-buffering": "no" },
  });
}
