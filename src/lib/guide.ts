import { APP_NAME } from "./brand";
import { TRASH_DAYS } from "./trash";

/**
 * §8.11 GUIDE-2 사용법 화면(/guide)의 단계. 앱(WebView)이면 담는 법이 다르다(ONB-2와 같은 기준).
 * 첫 실행 슬라이드(ONB)는 짧은 소개이고, 이 화면은 언제든 다시 찾아보는 자세한 설명이다.
 */
export type GuideStep = {
  id: "add" | "saved" | "open" | "mustbuy" | "decide" | "alerts" | "cards" | "trash";
  title: string;
  body: string;
  /** 굵은 이름 + 설명 줄 */
  items?: { label: string; text: string }[];
  /** 이 단계와 관련된 화면으로 가는 링크 */
  link?: { href: string; label: string };
};

export function guideSteps(app: boolean): GuideStep[] {
  return [
    {
      id: "add",
      title: "상품 담기",
      body: "마음에 드는 상품을 저장함에 넣어요. 이름과 가격, 할인 정보는 알아서 채워져요.",
      items: app ? ADD_APP : ADD_WEB,
    },
    {
      id: "saved",
      title: "저장함에서 모아 보기",
      body: "담은 상품은 종류별로 나뉘어요. 위쪽의 '전체', '신발' 같은 버튼이나 아래 폴더를 누르면 그 종류만 모아 볼 수 있어요.",
      link: { href: "/saved", label: "저장함 열기" },
    },
    {
      id: "open",
      title: "쇼핑몰에서 다시 보기",
      body: "상품 사진이나 이름을 누르면 담았던 쇼핑몰 페이지가 새 탭으로 열려요. 스크린샷으로 담은 상품은 ⋯ 메뉴의 [링크 넣기]에 쇼핑몰 주소를 붙여 넣으면 똑같이 열려요.",
    },
    {
      id: "mustbuy",
      title: "꼭 살 상품에 별 달기",
      body: "사진 오른쪽 위 별을 누르면 '무조건 살 것'으로 모여요. 별을 누른 상품의 할인이 끝나 가면 '뭐 사지?'에서 알려 줘요.",
    },
    {
      id: "decide",
      title: "샀는지 정하기",
      body: "상품 아래 [샀어요]나 [포기했어요]를 누르면 정리돼요. 잘못 눌렀으면 [되돌리기]를 누르세요. ⋯ 메뉴에서는 할인을 다시 확인하거나 할인 종료일을 적을 수 있어요.",
    },
    {
      id: "alerts",
      title: "뭐 사지?",
      body: "약속이나 여행 같은 일정을 적으면 그날 필요한 상품을 저장함에서 알려 줘요.",
      link: { href: "/alerts", label: "뭐 사지? 열기" },
    },
    {
      id: "cards",
      title: "정리",
      body: "할인이 곧 끝나는 상품을 한 장씩 넘기며 살지 말지 정해요.",
      link: { href: "/cards", label: "정리 열기" },
    },
    {
      id: "trash",
      title: "삭제와 휴지통",
      body: `⋯ 메뉴에서 삭제한 상품은 휴지통으로 가요. ${TRASH_DAYS}일 안에는 되살릴 수 있어요.`,
      link: { href: "/trash", label: "휴지통 열기" },
    },
  ];
}

const ADD_WEB = [
  { label: "링크", text: "화면 아래 입력창에 쇼핑몰 주소를 붙여 넣고 보내요." },
  { label: "스크린샷", text: "입력창의 클립 버튼으로 고르거나, 끌어다 놓거나, 붙여 넣어요." },
  { label: "아이폰", text: "설정에서 단축어를 추가하면 쇼핑 앱의 공유 버튼으로 바로 담을 수 있어요." },
];

const ADD_APP = [
  { label: "공유", text: `쇼핑 앱에서 [공유]를 누르고 ${APP_NAME}을 골라요.` },
  { label: "입력창", text: "화면 아래 입력창에 링크를 붙여 넣거나 스크린샷을 골라요." },
  { label: "자동 담기", text: "설정에서 스크린샷 자동 담기를 켜면 스크린샷을 찍을 때 담을지 물어봐요." },
];
