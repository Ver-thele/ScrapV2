import type { MainCategory } from "@/domain/product";
import { BabyBottleIcon, BagIcon, BottleIcon, BoxIcon, CupIcon, DeviceIcon, GemIcon, HangerIcon, LampIcon, PawIcon, ShoeIcon, TentIcon } from "./icons";

/** 대분류별 선 아이콘(색 없음). 사진이 없는 상품 자리에 쓴다. */
export function CategoryIcon({ main, size }: { main: MainCategory; size?: number }) {
  switch (main) {
    case "신발":
      return <ShoeIcon size={size} />;
    case "가방":
      return <BagIcon size={size} />;
    case "액세서리":
      return <GemIcon size={size} />;
    case "뷰티":
      return <BottleIcon size={size} />;
    case "식품":
      return <CupIcon size={size} />;
    case "디지털·가전":
      return <DeviceIcon size={size} />;
    case "리빙":
      return <LampIcon size={size} />;
    case "취미·스포츠":
      return <TentIcon size={size} />;
    case "반려동물":
      return <PawIcon size={size} />;
    case "유아·출산":
      return <BabyBottleIcon size={size} />;
    case "기타":
      return <BoxIcon size={size} />;
    default:
      // 상의·하의·아우터·원피스·언더웨어·홈웨어
      return <HangerIcon size={size} />;
  }
}
