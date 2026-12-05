import { SavedSkeleton } from "@/components/SavedSkeleton";

/** 서버 응답을 기다리는 동안 바로 보이는 뼈대(이동이 멈춘 것처럼 보이지 않게, 프리페치 대상). */
export default function Loading() {
  return <SavedSkeleton variant="products" />;
}
