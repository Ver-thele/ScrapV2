import "server-only";
import { cookies } from "next/headers";
import type { DeviceCode } from "@/domain/device";
import { getRepo } from "@/server/repo";
import { RepoError } from "@/server/repo/types";
import { isDeviceCode, SID_COOKIE } from "@/server/device";

export class NoDeviceError extends Error {
  constructor() {
    super("기기 정보를 찾지 못했어요. 새로고침해 주세요.");
    this.name = "NoDeviceError";
  }
}

/**
 * 지금 요청의 기기 코드. devices 행이 없으면 만든다(SPEC §4).
 * sid는 프록시가 발급하므로 보통 항상 있다.
 */
export async function getDeviceId(): Promise<DeviceCode> {
  const sid = (await cookies()).get(SID_COOKIE)?.value;
  if (!isDeviceCode(sid)) throw new NoDeviceError();
  await getRepo().devices.ensure(sid);
  return sid;
}

/**
 * 셸(layout)용: 기기 행을 만들어 두되, sid가 없거나(프록시 제외 경로의 404 등)
 * 저장소가 잠시 안 될 때도 화면 전체를 깨뜨리지 않는다. 실패는 repo가 코드만 남긴다.
 */
export async function touchCurrentDevice(): Promise<void> {
  try {
    await getDeviceId();
  } catch (e) {
    if (!(e instanceof NoDeviceError) && !(e instanceof RepoError)) throw e;
  }
}
