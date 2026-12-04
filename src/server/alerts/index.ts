import "server-only";
import { getRepo } from "@/server/repo";
import { createAlertService, type AlertService } from "./service";

export function getAlertService(): AlertService {
  return createAlertService({ repo: getRepo() });
}
