// 웹앱 설치 조건을 맞추기 위한 최소 서비스 워커. 캐시하지 않는다(모든 요청은 그대로 네트워크로).
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", () => {});
