import "server-only";
import { after } from "next/server";
import type { SaveChannel } from "@/domain/event";
import { getEnv } from "@/lib/env";
import { pickExtractor } from "@/server/extractor";
import { getRepo } from "@/server/repo";
import { createProductService, type ProductService } from "./service";

function afterResponse(task: () => Promise<void>): void {
  try {
    after(task);
  } catch {
    void task();
  }
}

/**
 * 요청 시점의 env로 서비스를 만든다(값이 작아 매번 만들어도 된다).
 * channel = 담는 경로(LOG-4 사용 지표). 담지 않는 요청은 주지 않아도 된다.
 */
export function getProductService(opts: { channel?: SaveChannel } = {}): ProductService {
  const env = getEnv();
  return createProductService({
    channel: opts.channel,
    repo: getRepo(),
    // 분석기는 요청마다 만들고, 썸네일 저장을 이 기기에 묶는다(SPEC §6)
    makeExtractor: (_deviceId, saveImage) =>
      pickExtractor({ ANTHROPIC_API_KEY: env.ANTHROPIC_API_KEY, EXTRACTOR: env.EXTRACTOR }, saveImage).extractor,
    limits: { perDevice: env.LIMIT_PER_DEVICE, global: env.LIMIT_GLOBAL },
    // TR-4 지연 정리는 응답을 보낸 뒤에 한다(저장함 이동 속도). 서버 컴포넌트·라우트 핸들러 모두 지원
    // 요청 범위 밖(테스트·스크립트)이라 after가 던지면 기다리지 않고 바로 실행한다
    defer: afterResponse,
    // LOG-7 사용 지표도 응답 뒤에 기록한다
    deferEvents: afterResponse,
  });
}
