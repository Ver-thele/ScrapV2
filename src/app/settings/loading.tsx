import { SettingsSkeleton } from "@/components/SavedSkeleton";

/** 설정은 서버에서 기기 코드를 읽어 그리므로, 그동안 바로 보이는 뼈대. */
export default function Loading() {
  return <SettingsSkeleton />;
}
