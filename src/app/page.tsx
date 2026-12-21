import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { StartScreen } from "@/components/StartScreen";
import { ENTRY_COOKIE } from "@/domain/auth";
import { getRepo } from "@/server/repo";
import { isDeviceCode, SID_COOKIE } from "@/server/device";

export const dynamic = "force-dynamic";

/**
 * SPEC §4.1·§10 첫 화면: 처음 온 브라우저는 시작 화면(로그인 / 게스트로 로그인).
 * 로그인한 브라우저나 [게스트로 로그인]을 고른 브라우저는 바로 저장함으로 간다.
 */
export default async function Home() {
  const jar = await cookies();
  if (jar.get(ENTRY_COOKIE)?.value === "guest") redirect("/saved");
  const sid = jar.get(SID_COOKIE)?.value;
  if (isDeviceCode(sid) && (await signedIn(sid))) redirect("/saved");
  return <StartScreen />;
}

async function signedIn(sid: string): Promise<boolean> {
  try {
    return (await getRepo().accounts.userOf(sid)) !== null;
  } catch {
    return false; // 저장소가 잠시 안 되면 시작 화면을 보여 준다
  }
}
