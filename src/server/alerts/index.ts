import "server-only";
import { getRepo } from "@/server/repo";
import { pickScheduleInterpreter } from "@/server/schedule/interpreter";
import { createAlertService, type AlertService } from "./service";

export function getAlertService(): AlertService {
  return createAlertService({ repo: getRepo(), interpreter: pickScheduleInterpreter().interpreter });
}
