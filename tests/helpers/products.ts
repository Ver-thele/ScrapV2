import type { NewProduct } from "@/server/repo/types";

let seq = 0;

/** 테스트용 저장 입력. 필요한 필드만 덮어쓴다. */
export function newProduct(over: Partial<NewProduct> = {}): NewProduct {
  seq += 1;
  const base: NewProduct = {
    source: "musinsa",
    url: `https://www.musinsa.com/products/${Date.now()}${seq}`,
    name: "헤링본 울 니트",
    brand: "브랜드",
    imageUrl: "https://image.example.com/a.jpg",
    imagePath: null,
    price: 69000,
    originalPrice: 99000,
    currency: "KRW",
    category: { main: "상의", sub: "니트" },
    attributes: { season: ["fall", "winter"], color: "그레이", formality: "casual", style_tags: ["미니멀"] },
    discount: {
      isOnSale: true,
      salePrice: 69000,
      endsAt: "2026-12-10T14:59:59.000Z",
      fetchedAt: "2026-12-04T03:00:00.000Z",
    },
  };
  return { ...base, ...over };
}

export function screenshotProduct(over: Partial<NewProduct> = {}): NewProduct {
  return newProduct({ source: "screenshot", url: null, imageUrl: null, ...over });
}
