import type { Category } from "@/domain/product";

/**
 * 위에서부터 먼저 매칭. 구체적인 키워드를 앞에 둔다.
 * requires가 있으면 그 낱말 중 하나도 함께 있어야 하고, exclude 낱말이 있으면 그 규칙은 건너뛴다.
 * 모델(Claude)이 분류를 못 했을 때만 쓰는 예비 분류기다(mock 분석기는 이것만 쓴다).
 */
type Rule = { keywords: string[]; requires?: string[]; exclude?: string[]; category: Category };

const PET_WORDS = ["강아지", "고양이", "반려견", "반려묘", "반려동물", "애견", "애묘", "펫용", "펫푸드"];
const BABY_WORDS = ["아기", "신생아", "유아", "베이비", "아동", "키즈", "영아"];

const RULES: Rule[] = [
  // M8 짧은 키워드가 다른 낱말 안에 있어 잘못 걸리던 이름(크림·컵·캡)
  { keywords: ["아이스크림", "생크림", "케이크"], category: { main: "식품", sub: "음료/간식" } },
  { keywords: ["캡슐커피", "커피캡슐", "캡슐 커피"], category: { main: "식품", sub: "음료/간식" } },
  { keywords: ["컵라면"], category: { main: "식품", sub: "가공식품" } },
  // M8 반려동물·유아·출산은 패션보다 먼저("강아지 패딩", "유아 내복")
  { keywords: ["간식", "사료", "츄르", "개껌", "캔"], requires: PET_WORDS, category: { main: "반려동물", sub: "사료/간식" } },
  { keywords: ["사료", "츄르", "개껌"], category: { main: "반려동물", sub: "사료/간식" } },
  { keywords: ["캣타워", "배변패드", "스크래쳐", ...PET_WORDS], category: { main: "반려동물", sub: "용품" } },
  { keywords: ["기저귀", "젖병", "쪽쪽이", "공갈젖꼭지"], category: { main: "유아·출산", sub: "기저귀/위생" } },
  { keywords: ["분유", "이유식"], category: { main: "유아·출산", sub: "기타" } },
  {
    keywords: ["내복", "옷", "티셔츠", "바지", "우주복", "바디슈트", "점퍼", "원피스", "패딩", "운동화", "신발", "양말"],
    requires: BABY_WORDS,
    category: { main: "유아·출산", sub: "의류" },
  },
  { keywords: ["유모차", "카시트", "아기띠", "보행기", "바운서", ...BABY_WORDS], category: { main: "유아·출산", sub: "장난감/용품" } },
  // M8 언더웨어·홈웨어는 상의·하의보다 먼저("잠옷 바지")
  { keywords: ["잠옷", "파자마", "홈웨어", "라운지웨어", "수면바지"], category: { main: "언더웨어·홈웨어", sub: "잠옷/홈웨어" } },
  { keywords: ["양말", "삭스", "스타킹", "덧신"], category: { main: "언더웨어·홈웨어", sub: "양말" } },
  { keywords: ["속옷", "팬티", "드로즈", "브래지어", "브라렛", "브라탑", "언더웨어", "내복", "내의", "런닝셔츠"], category: { main: "언더웨어·홈웨어", sub: "속옷" } },
  // 패션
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
  { keywords: ["샌들", "슬리퍼", "쪼리", "크록스"], category: { main: "신발", sub: "샌들/슬리퍼" } },
  { keywords: ["단화", "플랫", "메리제인", "슬립온"], category: { main: "신발", sub: "단화" } },
  { keywords: ["백팩", "배낭"], category: { main: "가방", sub: "백팩" } },
  { keywords: ["크로스백", "크로스", "메신저", "슬링백"], category: { main: "가방", sub: "크로스" } },
  { keywords: ["토트", "숄더", "에코백", "가방", "백 "], category: { main: "가방", sub: "숄더/토트" } },
  { keywords: ["비니", "모자", "캡", "버킷햇", "베레"], category: { main: "액세서리", sub: "모자" } },
  { keywords: ["목도리", "머플러", "장갑", "스카프"], category: { main: "액세서리", sub: "목도리/장갑" } },
  { keywords: ["목걸이", "반지", "귀걸이", "팔찌"], category: { main: "액세서리", sub: "주얼리" } },
  { keywords: ["벨트"], category: { main: "액세서리", sub: "벨트" } },
  // EXT-2·M8 쇼핑 전반(패션 규칙 뒤에 둔다). 가전은 '커피'·'헤어'보다 먼저("커피머신", "헤어 드라이기")
  { keywords: ["스마트워치", "애플워치", "워치", "스마트밴드"], category: { main: "디지털·가전", sub: "웨어러블" } },
  { keywords: ["카메라", "미러리스", "dslr", "액션캠", "고프로", "캠코더"], category: { main: "디지털·가전", sub: "카메라" } },
  {
    keywords: ["전기포트", "커피포트", "커피머신", "에스프레소 머신", "에어프라이어", "전자레인지", "밥솥", "믹서기", "블렌더", "토스터", "식기세척기", "오븐", "인덕션", "정수기", "냉장고"],
    category: { main: "디지털·가전", sub: "주방가전" },
  },
  {
    keywords: ["청소기", "가습기", "제습기", "드라이기", "선풍기", "세탁기", "건조기", "공기청정기", "에어컨", "히터", "다리미", "전기장판"],
    category: { main: "디지털·가전", sub: "생활가전" },
  },
  { keywords: ["향수", "퍼퓸", "코롱", "오 드"], category: { main: "뷰티", sub: "향수" } },
  { keywords: ["립", "틴트", "쿠션", "파운데이션", "마스카라", "아이섀도", "블러셔", "컨실러"], exclude: ["클립", "슬립", "필립스"], category: { main: "뷰티", sub: "메이크업" } },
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
  { keywords: ["이불", "베개", "침구", "토퍼", "침대패드", "매트리스 커버", "담요"], category: { main: "리빙", sub: "침구" } },
  { keywords: ["욕실", "샤워기", "샤워헤드", "수전", "변기", "청소솔", "청소포", "물걸레", "밀대", "락스"], category: { main: "리빙", sub: "욕실/청소" } },
  { keywords: ["프라이팬", "냄비", "그릇", "컵", "텀블러", "수저", "도마", "주방"], category: { main: "리빙", sub: "주방" } },
  { keywords: ["소파", "의자", "책상", "선반", "수납장", "침대", "매트리스", "테이블"], category: { main: "리빙", sub: "가구" } },
  { keywords: ["조명", "러그", "커튼", "액자", "화병", "캔들", "디퓨저"], category: { main: "리빙", sub: "인테리어" } },
  { keywords: ["휴지", "세제", "수건", "칫솔", "치약", "물티슈", "생활"], category: { main: "리빙", sub: "생활용품" } },
];

const FALLBACK: Category = { main: "기타", sub: "기타" };

/** 상품명(필요하면 브랜드 포함)으로 카테고리를 결정. 규칙 기반, 매칭 없으면 기타>기타 */
export function classify(name: string): Category {
  const text = name.toLowerCase() + " ";
  const has = (words: readonly string[]) => words.some((k) => text.includes(k));
  for (const rule of RULES) {
    if (rule.exclude && has(rule.exclude)) continue;
    if (rule.requires && !has(rule.requires)) continue;
    if (has(rule.keywords)) return rule.category;
  }
  return FALLBACK;
}
