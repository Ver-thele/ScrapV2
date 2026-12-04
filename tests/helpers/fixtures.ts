/** 이전 src/modules/a/fixtures.ts 이식(테스트 전용). 상품 36개, now 기준 상대 날짜. */
import type { Product } from "@/domain/product";
import { classify } from "@/server/extractor/classifier";

type Row = {
  name: string;
  brand: string;
  source: "musinsa" | "29cm";
  price: number;
  original: number | null;
  /** 할인 종료까지 남은 일수. null이면 종료일 미상/상시 */
  endsInDays: number | null;
  season: Array<"spring" | "summer" | "fall" | "winter">;
  color: string;
  formality: "casual" | "smart_casual" | "formal";
  tags: string[];
  status?: "saved" | "purchased" | "dropped";
  mustBuy?: boolean;
};

const ROWS: Row[] = [
  { name: "오버사이즈 램스울 니트", brand: "마르디메크르디", source: "musinsa", price: 59000, original: 89000, endsInDays: 1, season: ["fall", "winter"], color: "베이지", formality: "casual", tags: ["미니멀"], mustBuy: true },
  { name: "케이블 니트 풀오버", brand: "무신사 스탠다드", source: "musinsa", price: 39900, original: 49900, endsInDays: 3, season: ["fall", "winter"], color: "네이비", formality: "casual", tags: ["베이직"] },
  { name: "하프넥 울 니트", brand: "렉토", source: "29cm", price: 129000, original: null, endsInDays: null, season: ["fall", "winter"], color: "그레이", formality: "smart_casual", tags: ["모던"] },
  { name: "옥스포드 셔츠", brand: "라퍼지스토어", source: "musinsa", price: 45000, original: 59000, endsInDays: 2, season: ["spring", "fall"], color: "화이트", formality: "smart_casual", tags: ["오피스"] },
  { name: "스트라이프 셔츠", brand: "비바스튜디오", source: "29cm", price: 68000, original: null, endsInDays: null, season: ["spring", "summer"], color: "블루", formality: "casual", tags: ["캐주얼"] },
  { name: "포멀 드레스 셔츠", brand: "시스템옴므", source: "29cm", price: 98000, original: 140000, endsInDays: 6, season: ["spring", "summer", "fall"], color: "화이트", formality: "formal", tags: ["결혼식", "오피스"] },
  { name: "베이직 반팔 티셔츠", brand: "무신사 스탠다드", source: "musinsa", price: 12900, original: 15900, endsInDays: 4, season: ["summer"], color: "화이트", formality: "casual", tags: ["베이직"] },
  { name: "헤비 코튼 롱슬리브", brand: "예일", source: "musinsa", price: 35000, original: null, endsInDays: null, season: ["spring", "fall"], color: "차콜", formality: "casual", tags: ["스트릿"] },
  { name: "기모 후드 맨투맨", brand: "챔피온", source: "musinsa", price: 54000, original: 69000, endsInDays: 2, season: ["fall", "winter"], color: "그레이", formality: "casual", tags: ["스포티"] },
  { name: "와이드 데님 팬츠 청바지", brand: "리바이스", source: "musinsa", price: 79000, original: 109000, endsInDays: 5, season: ["spring", "fall"], color: "인디고", formality: "casual", tags: ["스트릿"] },
  { name: "원턱 슬랙스", brand: "토피", source: "musinsa", price: 49000, original: 62000, endsInDays: 1, season: ["spring", "fall", "winter"], color: "블랙", formality: "smart_casual", tags: ["오피스", "결혼식"], mustBuy: true },
  { name: "와이드 슬랙스", brand: "무신사 스탠다드", source: "musinsa", price: 39900, original: null, endsInDays: null, season: ["spring", "summer", "fall"], color: "차콜", formality: "smart_casual", tags: ["오피스"], status: "purchased" },
  { name: "카고 조거 팬츠", brand: "디키즈", source: "musinsa", price: 59000, original: 74000, endsInDays: 7, season: ["spring", "fall"], color: "카키", formality: "casual", tags: ["워크웨어"], status: "dropped" },
  { name: "플리츠 롱 스커트", brand: "마뗑킴", source: "29cm", price: 76000, original: null, endsInDays: null, season: ["spring", "summer"], color: "블랙", formality: "smart_casual", tags: ["페미닌"] },
  { name: "울 블렌드 싱글 코트", brand: "로우클래식", source: "29cm", price: 289000, original: 420000, endsInDays: 2, season: ["winter"], color: "카멜", formality: "formal", tags: ["클래식", "결혼식"], mustBuy: true },
  { name: "트렌치 코트", brand: "아모멘토", source: "29cm", price: 359000, original: null, endsInDays: null, season: ["spring", "fall"], color: "베이지", formality: "smart_casual", tags: ["클래식"] },
  { name: "숏 패딩 푸퍼", brand: "노스페이스", source: "musinsa", price: 219000, original: 329000, endsInDays: 3, season: ["winter"], color: "블랙", formality: "casual", tags: ["아웃도어"] },
  { name: "롱 다운 패딩", brand: "내셔널지오그래픽", source: "musinsa", price: 189000, original: 299000, endsInDays: 9, season: ["winter"], color: "네이비", formality: "casual", tags: ["아웃도어"] },
  { name: "블루종 자켓", brand: "인사일런스", source: "musinsa", price: 98000, original: 129000, endsInDays: 4, season: ["spring", "fall"], color: "올리브", formality: "casual", tags: ["스트릿"] },
  { name: "테일러드 자켓", brand: "시스템", source: "29cm", price: 249000, original: 380000, endsInDays: 6, season: ["spring", "fall"], color: "그레이", formality: "formal", tags: ["오피스", "결혼식"] },
  { name: "브이넥 울 가디건", brand: "무신사 스탠다드", source: "musinsa", price: 45900, original: null, endsInDays: null, season: ["spring", "fall"], color: "오트밀", formality: "smart_casual", tags: ["베이직"] },
  { name: "플로럴 롱 원피스", brand: "유라고", source: "29cm", price: 89000, original: 128000, endsInDays: 2, season: ["spring", "summer"], color: "아이보리", formality: "smart_casual", tags: ["결혼식", "페미닌"] },
  { name: "슬립 드레스", brand: "아더에러", source: "29cm", price: 158000, original: null, endsInDays: null, season: ["summer"], color: "블랙", formality: "formal", tags: ["파티"] },
  { name: "에어포스 스니커즈", brand: "나이키", source: "musinsa", price: 139000, original: 149000, endsInDays: 8, season: ["spring", "summer", "fall"], color: "화이트", formality: "casual", tags: ["스트릿"] },
  { name: "뉴발란스 530 러닝화", brand: "뉴발란스", source: "musinsa", price: 119000, original: null, endsInDays: null, season: ["spring", "summer", "fall"], color: "실버", formality: "casual", tags: ["스포티"], status: "purchased" },
  { name: "첼시 부츠", brand: "닥터마틴", source: "musinsa", price: 229000, original: 259000, endsInDays: 3, season: ["fall", "winter"], color: "블랙", formality: "smart_casual", tags: ["클래식"] },
  { name: "레더 워커 부츠", brand: "레드윙", source: "29cm", price: 459000, original: null, endsInDays: null, season: ["fall", "winter"], color: "브라운", formality: "casual", tags: ["워크웨어"] },
  { name: "페니 로퍼", brand: "스페리", source: "29cm", price: 149000, original: 189000, endsInDays: 1, season: ["spring", "summer", "fall"], color: "브라운", formality: "smart_casual", tags: ["프레피"] },
  { name: "더비 구두", brand: "금강제화", source: "29cm", price: 198000, original: 280000, endsInDays: 5, season: ["spring", "fall", "winter"], color: "블랙", formality: "formal", tags: ["결혼식", "오피스"], mustBuy: true },
  { name: "메리제인 단화", brand: "수아레", source: "29cm", price: 79000, original: null, endsInDays: null, season: ["spring", "fall"], color: "블랙", formality: "smart_casual", tags: ["페미닌"] },
  { name: "나일론 백팩", brand: "포터", source: "musinsa", price: 189000, original: null, endsInDays: null, season: ["spring", "summer", "fall", "winter"], color: "블랙", formality: "casual", tags: ["데일리"] },
  { name: "미니 숄더백", brand: "앤아더스토리즈", source: "29cm", price: 129000, original: 159000, endsInDays: 2, season: ["spring", "summer", "fall", "winter"], color: "아이보리", formality: "smart_casual", tags: ["데일리"] },
  { name: "슬링 크로스백", brand: "아디다스", source: "musinsa", price: 35000, original: 45000, endsInDays: 10, season: ["spring", "summer", "fall", "winter"], color: "블랙", formality: "casual", tags: ["스포티"] },
  { name: "울 비니", brand: "칼하트", source: "musinsa", price: 29000, original: 36000, endsInDays: 3, season: ["fall", "winter"], color: "그레이", formality: "casual", tags: ["스트릿"] },
  { name: "캐시미어 머플러", brand: "아르켓", source: "29cm", price: 89000, original: 119000, endsInDays: 4, season: ["winter"], color: "베이지", formality: "smart_casual", tags: ["클래식"] },
  { name: "가죽 벨트", brand: "마크곤잘레스", source: "musinsa", price: 32000, original: null, endsInDays: null, season: ["spring", "summer", "fall", "winter"], color: "블랙", formality: "smart_casual", tags: ["베이직"] },
];

const DAY = 86_400_000;

/** now 기준 상대 날짜로 샘플 상품을 생성 (할인 종료일이 항상 미래가 되도록) */
export function buildFixtures(now: Date = new Date()): Product[] {
  const iso = (ms: number) => new Date(ms).toISOString();
  return ROWS.map((r, i) => {
    const created = now.getTime() - (ROWS.length - i) * DAY;
    return {
      id: `00000000-0000-4000-8000-${String(i + 1).padStart(12, "0")}`,
      source: r.source,
      url: `https://${r.source === "musinsa" ? "www.musinsa.com/products" : "www.29cm.co.kr/products"}/${100000 + i}`,
      name: r.name,
      brand: r.brand,
      imageUrl: null,
      price: r.price,
      originalPrice: r.original,
      currency: "KRW" as const,
      category: classify(r.name),
      attributes: {
        season: r.season,
        color: r.color,
        formality: r.formality,
        style_tags: r.tags,
      },
      discount: {
        isOnSale: r.original !== null,
        salePrice: r.original !== null ? r.price : null,
        endsAt: r.endsInDays === null ? null : iso(now.getTime() + r.endsInDays * DAY),
        fetchedAt: iso(now.getTime()),
      },
      status: r.status ?? "saved",
      mustBuy: r.mustBuy ?? false,
      mustBuyNote: null,
      mustBuyAt: r.mustBuy ? iso(created) : null,
      deletedAt: null,
      createdAt: iso(created),
      updatedAt: iso(created),
    };
  });
}
