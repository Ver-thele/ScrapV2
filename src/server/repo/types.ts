import type { Device, DeviceCode } from "@/domain/device";

/**
 * 저장소 인터페이스. 메모리 구현과 Supabase 구현이 같은 계약을 따른다(tests/repo/*.contract.test.ts).
 * 모든 함수는 deviceId를 첫 인자로 받는다.
 */
export interface DeviceRepo {
  /** 행이 없으면 만들고, last_seen_at은 마지막 갱신에서 하루가 지났을 때만 갱신한다. */
  ensure(deviceId: DeviceCode, now?: Date): Promise<void>;
  exists(deviceId: DeviceCode): Promise<boolean>;
  get(deviceId: DeviceCode): Promise<Device | null>;
}

export interface Repo {
  devices: DeviceRepo;
}

/** last_seen_at 갱신 간격(SPEC §4 "하루 한 번이면 충분"). */
export const LAST_SEEN_INTERVAL_MS = 24 * 60 * 60 * 1000;

/** 저장소 오류. 사용자에게 보여 줄 문장만 담고 내부 정보(기기 코드·키)는 담지 않는다. */
export class RepoError extends Error {
  constructor(message = "잠시 후 다시 시도해 주세요.") {
    super(message);
    this.name = "RepoError";
  }
}
