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
  { keywords: ["크로스백", "크로스", "메신저", "슬링백"], category: { main: "가방", sub: "크로스" } },
  { keywords: ["토트", "숄더", "에코백", "가방", "백 "], category: { main: "가방", sub: "숄더/토트" } },
  { keywords: ["비니", "모자", "캡", "버킷햇", "베레"], category: { main: "액세서리", sub: "모자" } },
  { keywords: ["목도리", "머플러", "장갑", "스카프"], category: { main: "액세서리", sub: "목도리/장갑" } },
  { keywords: ["목걸이", "반지", "귀걸이", "팔찌"], category: { main: "액세서리", sub: "주얼리" } },
  { keywords: ["벨트"], category: { main: "액세서리", sub: "벨트" } },
  // EXT-2 쇼핑 전반(패션 규칙 뒤에 둔다)
  { keywords: ["전기포트", "커피포트", "청소기", "에어프라이어", "가습기", "제습기", "드라이기", "선풍기", "전자레인지", "냉장고", "세탁기"], category: { main: "디지털·가전", sub: "생활가전" } },
  { keywords: ["향수", "퍼퓸", "코롱", "오 드"], category: { main: "뷰티", sub: "향수" } },
  { keywords: ["립", "틴트", "쿠션", "파운데이션", "마스카라", "아이섀도", "블러셔", "컨실러"], category: { main: "뷰티", sub: "메이크업" } },
  { keywords: ["샴푸", "트리트먼트", "바디워시", "바디로션", "헤어"], category: { main: "뷰티", sub: "헤어/바디" } },
  { keywords: ["크림", "토너", "세럼", "앰플", "에센스", "선크림", "클렌징", "마스크팩", "스킨", "로션"], category: { main: "뷰티", sub: "스킨케어" } },
  { keywords: ["프로틴", "단백질", "비타민", "유산균", "영양제", "홍삼", "오메가"], category: { main: "식품", sub: "건강식품" } },
  { keywords: ["음료", "콜라", "사이다", "커피", "주스", "생수", "과자", "초콜릿", "젤리", "간식"], category: { main: "식품", sub: "음료/간식" } },
  { keywords: ["과일", "채소", "한우", "삼겹", "정육", "수산", "계란", "쌀"], category: { main: "식품", sub: "신선식품" } },
  { keywords: ["라면", "즉석", "밀키트", "통조림", "소스", "냉동"], category: { main: "식품", sub: "가공식품" } },
  { keywords: ["이어폰", "헤드폰", "헤드셋", "스피커", "버즈", "에어팟"], category: { main: "디지털·가전", sub: "음향" } },
  { keywords: ["노트북", "모니터", "키보드", "마우스", "ssd", "데스크탑", "컴퓨터"], category: { main: "디지털·가전", sub: "컴퓨터" } },
  { keywords: ["아이폰", "갤럭시", "휴대폰", "스마트폰", "태블릿", "아이패드", "충전기", "케이스"], category: { main: "디지털·가전", sub: "휴대폰/태블릿" } },
  { keywords: ["텐트", "캠핑", "등산", "타프", "침낭", "랜턴", "아웃도어"], category: { main: "취미·스포츠", sub: "캠핑/아웃도어" } },
  { keywords: ["요가", "덤벨", "필라테스", "골프", "테니스", "헬스", "자전거"], category: { main: "취미·스포츠", sub: "운동" } },
  { keywords: ["도서", "소설", "에세이", "만년필", "볼펜", "다이어리", "노트 ", "문구"], category: { main: "취미·스포츠", sub: "도서/문구" } },
  { keywords: ["게임", "닌텐도", "플레이스테이션", "레고", "퍼즐", "피규어"], category: { main: "취미·스포츠", sub: "게임/취미" } },
  { keywords: ["프라이팬", "냄비", "그릇", "컵", "텀블러", "수저", "도마", "주방"], category: { main: "리빙", sub: "주방" } },
  { keywords: ["소파", "의자", "책상", "선반", "수납장", "침대", "매트리스", "테이블"], category: { main: "리빙", sub: "가구" } },
  { keywords: ["조명", "러그", "커튼", "액자", "화병", "캔들", "디퓨저"], category: { main: "리빙", sub: "인테리어" } },
  { keywords: ["휴지", "세제", "수건", "칫솔", "치약", "물티슈", "생활"], category: { main: "리빙", sub: "생활용품" } },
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
