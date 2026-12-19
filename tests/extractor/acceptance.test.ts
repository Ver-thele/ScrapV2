// 이전 tests/a/acceptance.test.ts의 분석 부분(분류·mock 추가). 저장소 부분은 tests/repo/*, tests/products/*로 옮겼다.
import { describe, expect, it } from "vitest";
import { CATEGORY_TREE, ExtractedProductSchema } from "@/domain/product";
import { classify } from "@/server/extractor/classifier";
import { createMockExtractor } from "@/server/extractor/mockExtractor";

const NOW = new Date("2026-11-30T00:00:00.000Z");
const extractor = createMockExtractor(() => NOW);

describe("분류", () => {
  it.each([
    ["오버사이즈 램스울 니트", "상의", "니트"],
    ["베이직 반팔 티셔츠", "상의", "티셔츠"],
    ["옥스포드 셔츠", "상의", "셔츠"],
    ["브이넥 울 가디건", "아우터", "가디건"],
    ["더비 구두", "신발", "구두"],
    ["에어포스 스니커즈", "신발", "스니커즈"],
    ["알 수 없는 물건", "기타", "기타"],
    // EXT-2 쇼핑 전반
    ["수분 크림 50ml", "뷰티", "스킨케어"],
    ["벨벳 립 틴트", "뷰티", "메이크업"],
    ["오 드 퍼퓸 100ml", "뷰티", "향수"],
    ["단백질 프로틴 쉐이크", "식품", "건강식품"],
    ["제로 콜라 24캔", "식품", "음료/간식"],
    ["노이즈캔슬링 무선 이어폰", "디지털·가전", "음향"],
    ["게이밍 노트북 16인치", "디지털·가전", "컴퓨터"],
    ["무선 전기포트", "디지털·가전", "주방가전"],
    ["원목 수납 선반", "리빙", "가구"],
    ["스텐 프라이팬 28cm", "리빙", "주방"],
    ["원터치 캠핑 텐트", "취미·스포츠", "캠핑/아웃도어"],
    ["요가 매트 8mm", "취미·스포츠", "운동"],
  ])("EXT-2 %s → %s>%s", (name, main, sub) => {
    expect(classify(name)).toEqual({ main, sub });
  });
  it.each([
    // 새 대분류
    ["강아지 간식 츄르 20개입", "반려동물", "사료/간식"],
    ["고양이 사료 2kg", "반려동물", "사료/간식"],
    ["원목 캣타워", "반려동물", "용품"],
    ["강아지 패딩 조끼", "반려동물", "용품"],
    ["신생아 기저귀 4단계", "유아·출산", "기저귀/위생"],
    ["유아 내복 세트", "유아·출산", "의류"],
    ["휴대용 유모차", "유아·출산", "장난감/용품"],
    ["면 드로즈 3팩", "언더웨어·홈웨어", "속옷"],
    ["극세사 잠옷 바지", "언더웨어·홈웨어", "잠옷/홈웨어"],
    ["장목 양말 5족", "언더웨어·홈웨어", "양말"],
    // 새 소분류
    ["여름 쪼리 슬리퍼", "신발", "샌들/슬리퍼"],
    ["스포츠 샌들", "신발", "샌들/슬리퍼"],
    ["미러리스 카메라 바디", "디지털·가전", "카메라"],
    ["갤럭시 워치7 44mm", "디지털·가전", "웨어러블"],
    ["애플워치 스트랩", "디지털·가전", "웨어러블"],
    ["에어프라이어 5L", "디지털·가전", "주방가전"],
    ["무선 청소기", "디지털·가전", "생활가전"],
    ["구스 이불 세트", "리빙", "침구"],
    ["메모리폼 베개", "리빙", "침구"],
    ["욕실 청소솔", "리빙", "욕실/청소"],
    ["필터 샤워기 헤드", "리빙", "욕실/청소"],
    // 잘못 걸리던 이름(짧은 키워드가 다른 낱말 안에 있음)
    ["바닐라 아이스크림 6개입", "식품", "음료/간식"],
    ["컵라면 12개", "식품", "가공식품"],
    ["캡슐커피 100개", "식품", "음료/간식"],
    ["브라운 울 니트", "상의", "니트"],
    ["카펫 러그 200x300", "리빙", "인테리어"],
  ])("M8 %s → %s>%s", (name, main, sub) => {
    expect(classify(name)).toEqual({ main, sub });
  });
  it("분류 결과는 항상 분류표 안에 있다", async () => {
    for (let i = 0; i < 30; i++) {
      const p = await extractor.extractFromLink(`https://www.musinsa.com/products/${i}`);
      expect((CATEGORY_TREE[p.category!.main] as readonly string[]).includes(p.category!.sub)).toBe(true);
    }
  });
});

describe("추가(링크/스크린샷) — mock 분석", () => {
  it("링크를 분석하면 스키마를 통과한다", async () => {
    const p = await extractor.extractFromLink("https://www.musinsa.com/products/12345");
    expect(() => ExtractedProductSchema.parse(p)).not.toThrow();
    expect(p.source).toBe("musinsa");
  });
  it("같은 링크는 같은 결과", async () => {
    const url = "https://www.29cm.co.kr/products/999";
    expect(await extractor.extractFromLink(url)).toEqual(await extractor.extractFromLink(url));
  });
  it("잘못된 URL은 거부한다", async () => {
    await expect(extractor.extractFromLink("not a url")).rejects.toThrow();
  });
  it("스크린샷으로 추가할 수 있다 (URL 없음)", async () => {
    const p = await extractor.extractFromScreenshot({ filename: "a.png", mimeType: "image/png", data: new Uint8Array([1, 2, 3]) });
    expect(p.source).toBe("screenshot");
    expect(p.url).toBeNull();
    expect(() => ExtractedProductSchema.parse(p)).not.toThrow();
  });
});
