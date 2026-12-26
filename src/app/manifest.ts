import type { MetadataRoute } from "next";
import { APP_DESCRIPTION, APP_NAME, APP_NAME_EN } from "@/lib/brand";

// 매니페스트는 CSS 변수를 못 쓴다. 값은 src/styles/tokens.css의 --bg, --primary와 같게 맞춘다(BRAND-2).
const BG = "#f2f4f6";
const PRIMARY = "#2f6fed";

/**
 * 웹앱 정보(SPEC §7.2). share_target 덕분에 안드로이드 공유 메뉴에 서비스 이름(APP_NAME)이 뜬다(/share 참고).
 * 서비스 워커는 캐시하지 않는 최소 구현이다(public/sw.js).
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: APP_NAME,
    short_name: APP_NAME,
    description: `${APP_NAME}(${APP_NAME_EN}). ${APP_DESCRIPTION}`,
    start_url: "/saved",
    display: "standalone",
    background_color: BG,
    theme_color: PRIMARY,
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    share_target: {
      action: "/share",
      method: "post",
      enctype: "multipart/form-data",
      params: {
        title: "title",
        text: "text",
        url: "url",
        files: [{ name: "file", accept: ["image/*"] }],
      },
    },
  };
}
