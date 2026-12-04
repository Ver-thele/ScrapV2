import type { Category } from "@/domain/product";

/** 위에서부터 먼저 매칭. 구체적인 키워드를 앞에 둔다. */
const RULES: Array<{ keywords: string[]; category: Category }> = [
  { keywords: ["가디건"], category: { main: "아우터", sub: "가디건" } },
  { keywords: ["패딩", "다운", "푸퍼"], category: { main: "아우터", sub: "패딩" } },
  { keywords: ["코트", "트렌치", "맥코트"], category: { main: "아우터", sub: "코트" } },
  { keywords: ["자켓", "재킷", "블루종", "점퍼", "바람막이", "무스탕"], category: { main: "아우터", sub: "자켓" } },
  { keywords: ["니트", "스웨터", "풀오버"], category: { main: "상의", sub: "니트" } },
  { keywords: ["맨투맨", "후드", "스웻", "스웨트"], category: { main: "상의", sub: "맨투맨/후드" } },
  { keywords: ["티셔츠", "반팔", "롱슬리브", "탱크탑", "나시"], category: { main: "상의", sub: "티셔츠" } },
  { keywords: ["셔츠", "블라우스"], category: { main: "상의", sub: "셔츠" } },
  { keywords: ["데님", "청바지", "진 "], category: { main: "하의", sub: "데님" } },
  { keywords: ["슬랙스"], category: { main: "하의", sub: "슬랙스" } },
  { keywords: ["스커트", "치마"], category: { main: "하의", sub: "스커트" } },
  { keywords: ["팬츠", "바지", "조거", "쇼츠", "카고"], category: { main: "하의", sub: "팬츠" } },
  { keywords: ["원피스", "드레스"], category: { main: "원피스", sub: "원피스" } },
  { keywords: ["스니커즈", "운동화", "러닝화", "에어포스", "뉴발란스"], category: { main: "신발", sub: "스니커즈" } },
  { keywords: ["부츠", "워커", "첼시"], category: { main: "신발", sub: "부츠" } },
  { keywords: ["로퍼", "더비", "옥스포드", "구두", "힐", "펌프스"], category: { main: "신발", sub: "구두" } },
  { keywords: ["단화", "플랫", "메리제인", "슬립온", "샌들", "슬리퍼"], category: { main: "신발", sub: "단화" } },
  { keywords: ["백팩", "배낭"], category: { main: "가방", sub: "백팩" } },
  { keywords: ["크로스백", "크로스", "메신저", "슬링"], category: { main: "가방", sub: "크로스" } },
  { keywords: ["토트", "숄더", "에코백", "가방", "백 "], category: { main: "가방", sub: "숄더/토트" } },
  { keywords: ["비니", "모자", "캡", "버킷햇", "베레"], category: { main: "액세서리", sub: "모자" } },
  { keywords: ["목도리", "머플러", "장갑", "스카프"], category: { main: "액세서리", sub: "목도리/장갑" } },
  { keywords: ["목걸이", "반지", "귀걸이", "팔찌"], category: { main: "액세서리", sub: "주얼리" } },
  { keywords: ["벨트"], category: { main: "액세서리", sub: "벨트" } },
];

const FALLBACK: Category = { main: "기타", sub: "기타" };

/** 상품명(필요하면 브랜드 포함)으로 카테고리를 결정. 규칙 기반, 매칭 없으면 기타>기타 */
export function classify(name: string): Category {
  const text = name.toLowerCase() + " ";
  for (const rule of RULES) {
    if (rule.keywords.some((k) => text.includes(k))) return rule.category;
  }
  return FALLBACK;
}
