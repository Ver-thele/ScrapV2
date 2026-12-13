/** SPEC §14 NAT-1: 안드로이드 앱 WebView는 UA 끝에 ScrapAndroid/<버전>을 붙인다. 서버 렌더링에서 앱인지 알 때 쓴다. */
export const ANDROID_APP_UA_TOKEN = "ScrapAndroid/";

export function isAndroidAppUserAgent(ua: string | null | undefined): boolean {
  return !!ua && ua.includes(ANDROID_APP_UA_TOKEN);
}
