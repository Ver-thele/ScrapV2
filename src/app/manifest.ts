import type { MetadataRoute } from "next";

// 매니페스트는 CSS 변수를 못 쓴다. 값은 src/styles/tokens.css의 --bg, --primary와 같게 맞춘다.
const BG = "#F5F6F8";
const PRIMARY = "#6C5CE7";

/**
 * 웹앱 정보(SPEC §7.2). share_target 덕분에 안드로이드 공유 메뉴에 "스크랩"이 뜬다(/share 참고).
 * 서비스 워커는 캐시하지 않는 최소 구현이다(public/sw.js).
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "스크랩",
    short_name: "스크랩",
    description: "찜한 옷을 한곳에 모으고, 살지 말지 정하게 도와줘요.",
    start_url: "/saved",
    display: "standalone",
    background_color: BG,
    theme_color: PRIMARY,
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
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
