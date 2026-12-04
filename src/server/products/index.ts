import "server-only";
import { getEnv } from "@/lib/env";
import { pickExtractor } from "@/server/extractor";
import { getRepo } from "@/server/repo";
import { createProductService, type ProductService } from "./service";

/** 요청 시점의 env로 서비스를 만든다(값이 작아 매번 만들어도 된다). */
export function getProductService(): ProductService {
  const env = getEnv();
  return createProductService({
    repo: getRepo(),
    // 분석기는 요청마다 만들고, 썸네일 저장을 이 기기에 묶는다(SPEC §6)
    makeExtractor: (_deviceId, saveImage) =>
      pickExtractor({ ANTHROPIC_API_KEY: env.ANTHROPIC_API_KEY, EXTRACTOR: env.EXTRACTOR }, saveImage).extractor,
    limits: { perDevice: env.LIMIT_PER_DEVICE, global: env.LIMIT_GLOBAL },
  });
}
