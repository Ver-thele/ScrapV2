"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { MainCategorySchema, type AddProductResponse, type Folder, type MainCategory, type Product } from "@/domain/product";
import { fetchProducts, restoreProduct } from "@/lib/clientApi";
import {
  filterInFolder,
  folderHref,
  folderSummaries,
  MUST_BUY_LABEL,
  mustBuyFolder,
  sortForFolder,
  subcategoriesOf,
} from "@/lib/productView";
import { UNDO_MS } from "@/lib/trash";
import { Composer, type ComposerHandle } from "./Composer";
import { FolderGrid } from "./FolderGrid";
import { IosShortcutHint } from "./IosShortcutHint";
import { MustBuyFilter } from "./MustBuyFilter";
import { ArrowDownIcon, ChevronLeftIcon, HeartIcon } from "./icons";
import { ProductCard } from "./ProductCard";
import { useToast } from "./Toast";

/** 담은 폴더·카드를 강조하는 시간. */
const HIGHLIGHT_MS = 2400;

type Highlight = { folder: MainCategory } | { card: string } | null;

/**
 * SPEC §8.1 저장함(/saved)과 폴더 안(/saved/[folder], /saved/mustbuy). 하단 입력창으로 바로 담는다(§7.1).
 * 담기에 성공하면 목록을 다시 불러오고, 상품이 들어간 폴더(폴더 안이면 새 카드)를 잠깐 강조한다.
 */
export function SavedView(props: {
  folder: Folder | null;
  initialProducts: Product[];
  trashCount: number;
  demo: boolean;
  /** 저장함 첫 화면 아래 아이폰 단축어 안내. env NEXT_PUBLIC_IOS_SHORTCUT_URL이 없으면 안 보인다. */
  iosShortcutUrl?: string;
}) {
  const { folder, demo } = props;
  const router = useRouter();
  const [products, setProducts] = useState<Product[]>(props.initialProducts);
  const [trashCount, setTrashCount] = useState(props.trashCount);
  const [highlight, setHighlight] = useState<Highlight>(null);
  const [sub, setSub] = useState<string | null>(null);
  const [mustBuyOnly, setMustBuyOnly] = useState(false); // SAV-6
  const [dragging, setDragging] = useState(false);
  const [wantFocus, setWantFocus] = useState(false);
  const composer = useRef<ComposerHandle>(null);
  const { show } = useToast();

  const load = useCallback(async () => {
    try {
      setProducts(await fetchProducts());
    } catch (e) {
      show({ text: e instanceof Error ? e.message : "목록을 불러오지 못했어요.", error: true });
    }
  }, [show]);

  // SPEC §7.2: 휴대폰 공유하기가 끝나면 /saved?shared=<대분류> 또는 ?shareError=<문장>으로 돌아온다. 토스트로 알리고 주소를 정리한다.
  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    const shared = MainCategorySchema.safeParse(sp.get("shared"));
    const shareError = sp.get("shareError");
    if (!shared.success && !shareError) return;
    // 주소는 누구나 만들 수 있으니 대분류는 분류표로 확인하고, 오류 문장은 길이를 제한한다
    if (shareError) show({ text: shareError.slice(0, 200), error: true });
    else if (shared.success) show({ text: `'${shared.data}' 폴더에 담았어요`, action: { label: "보러 가기", href: folderHref(shared.data) } });
    window.history.replaceState(null, "", window.location.pathname);
  }, [show]);

  // 서버가 새 목록을 주면(같은 화면으로 다시 이동, router.refresh 등) 그것을 쓴다
  useEffect(() => {
    setProducts(props.initialProducts);
  }, [props.initialProducts]);
  useEffect(() => {
    setTrashCount(props.trashCount);
  }, [props.trashCount]);

  useEffect(() => {
    setSub(null);
    setMustBuyOnly(false); // 폴더를 나가면 꺼진다(SAV-6)
  }, [folder]);

  // SAV-1 선반에서 상품을 누르고 들어오면(#p-<id>) 그 카드로 스크롤하고 잠깐 강조한다
  useEffect(() => {
    if (!folder) return;
    const m = /^#p-(.+)$/.exec(window.location.hash);
    if (!m) return;
    let id: string;
    try {
      id = decodeURIComponent(m[1]!);
    } catch {
      return;
    }
    setHighlight({ card: id });
  }, [folder]);

  // 강조는 잠깐만
  useEffect(() => {
    if (!highlight) return;
    const t = setTimeout(() => setHighlight(null), HIGHLIGHT_MS);
    const id = "folder" in highlight ? `folder-${highlight.folder}` : `p-${highlight.card}`;
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "folder" in highlight ? "nearest" : "center" });
    return () => clearTimeout(t);
  }, [highlight]);

  const isMustBuyFolder = folder === "mustbuy";
  const inFolder = useMemo(() => {
    if (!folder) return [];
    // SAV-2: 무조건 살 것 폴더 = 카테고리 무관, 결정 대기인 별 상품
    if (folder === "mustbuy") return sortForFolder(products.filter((p) => p.mustBuy && p.status === "saved"));
    return filterInFolder(products, folder, { sub: null, mustBuyOnly: false });
  }, [products, folder]);
  const folders = useMemo(() => folderSummaries(products), [products]);
  const mustBuy = useMemo(() => mustBuyFolder(products), [products]);

  // SAV-4: 폴더가 비면 저장함으로 돌아간다
  useEffect(() => {
    if (folder && inFolder.length === 0) router.replace("/saved");
  }, [folder, inFolder.length, router]);

  // SAV-5: 비어 있으면 데스크톱에서는 입력창에 자동 포커스
  useEffect(() => {
    if (!folder && products.length === 0 && window.matchMedia("(min-width: 641px)").matches) setWantFocus(true);
  }, [folder, products.length]);

  // SPEC §7.1: 이미지는 저장함 화면 어디에 끌어다 놓아도 입력창으로 들어간다
  useEffect(() => {
    let depth = 0;
    const hasFiles = (e: DragEvent) => Array.from(e.dataTransfer?.types ?? []).includes("Files");
    const enter = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      depth += 1;
      setDragging(true);
    };
    const over = (e: DragEvent) => {
      if (hasFiles(e)) e.preventDefault();
    };
    const leave = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      depth = Math.max(0, depth - 1);
      if (depth === 0) setDragging(false);
    };
    const drop = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      depth = 0;
      setDragging(false);
      if (e.dataTransfer?.files.length) composer.current?.addFiles(e.dataTransfer.files);
    };
    window.addEventListener("dragenter", enter);
    window.addEventListener("dragover", over);
    window.addEventListener("dragleave", leave);
    window.addEventListener("drop", drop);
    return () => {
      window.removeEventListener("dragenter", enter);
      window.removeEventListener("dragover", over);
      window.removeEventListener("dragleave", leave);
      window.removeEventListener("drop", drop);
    };
  }, []);

  const onAdded = useCallback(
    async ({ product, notice }: AddProductResponse) => {
      await load();
      const main = product.category.main;
      const text =
        notice === "duplicate"
          ? "이미 담은 상품이에요"
          : notice === "restored"
            ? "휴지통에 있던 상품을 다시 꺼냈어요"
            : `'${main}' 폴더에 담았어요`;
      if (notice === "restored") setTrashCount((n) => Math.max(0, n - 1));
      show({ text, action: folder === main ? undefined : { label: "보러 가기", href: folderHref(main) } });
      if (folder === null) setHighlight({ folder: main });
      else if (folder === main) {
        setSub(null);
        setHighlight({ card: product.id });
      }
    },
    [folder, load, show],
  );

  const onChanged = useCallback((p: Product) => {
    setProducts((prev) => prev.map((x) => (x.id === p.id ? p : x)));
  }, []);

  // TR-1: 확인창 없이 휴지통으로 옮기고 5초 동안 [되돌리기]. 토스트는 셸에 있어서 폴더가 비어 화면이 바뀌어도 남는다.
  const onDeleted = useCallback(
    (p: Product) => {
      setProducts((prev) => prev.filter((x) => x.id !== p.id));
      setTrashCount((n) => n + 1);
      show({
        text: "휴지통으로 옮겼어요",
        ms: UNDO_MS,
        action: {
          label: "되돌리기",
          onClick: () => {
            void restoreProduct(p.id)
              .then((back) => {
                setProducts((prev) => (prev.some((x) => x.id === back.id) ? prev : [back, ...prev]));
                setTrashCount((n) => Math.max(0, n - 1));
                router.refresh(); // 이미 다른 화면으로 옮겨 갔다면 그 화면도 새로 불러온다
                show({ text: "되돌렸어요" });
              })
              .catch((e: unknown) =>
                show({ text: e instanceof Error ? e.message : "되돌리지 못했어요. 휴지통에서 복원해 주세요.", error: true }),
              );
          },
        },
      });
    },
    [router, show],
  );
  const onMessage = useCallback((text: string) => show({ text, error: true }), [show]);

  const subs = folder && folder !== "mustbuy" ? subcategoriesOf(folder, inFolder) : [];
  // SAV-4·SAV-6: 소분류 칩과 "무조건 살 것 보기"를 함께 적용
  const shown = folder && folder !== "mustbuy" ? filterInFolder(products, folder, { sub, mustBuyOnly }) : inFolder;
  const pending = inFolder.filter((p) => p.status === "saved").length;

  return (
    <div className="page page--with-composer">
      {folder ? (
        <>
          <Link className="back-link" href="/saved">
            <ChevronLeftIcon size={18} />
            저장함
          </Link>
          <div className="page__head">
            <h1 className="page__title">{isMustBuyFolder ? MUST_BUY_LABEL : folder}</h1>
            <p className="page__count">
              {isMustBuyFolder ? `${inFolder.length}개` : `${inFolder.length}개 · 결정 대기 ${pending}개`}
            </p>
            {isMustBuyFolder ? null : (
              <div className="page__head-end">
                <MustBuyFilter checked={mustBuyOnly} onChange={setMustBuyOnly} />
              </div>
            )}
          </div>
          {subs.length >= 2 ? (
            <div className="chips" role="group" aria-label="소분류">
              <button type="button" className="chip" aria-pressed={sub === null} onClick={() => setSub(null)}>
                전체
              </button>
              {subs.map((s) => (
                <button key={s} type="button" className="chip" aria-pressed={sub === s} onClick={() => setSub(s)}>
                  {s}
                </button>
              ))}
            </div>
          ) : null}
          {mustBuyOnly && shown.length === 0 ? (
            <section className="card empty" aria-live="polite">
              <p className="empty__text">이 폴더에는 무조건 살 것이 없어요</p>
            </section>
          ) : null}
          <div className="product-grid">
            {shown.map((p) => (
              <div key={p.id} id={`p-${p.id}`}>
                <ProductCard
                  product={p}
                  highlight={highlight !== null && "card" in highlight && highlight.card === p.id}
                  onChanged={onChanged}
                  onDeleted={onDeleted}
                  onMessage={onMessage}
                />
              </div>
            ))}
          </div>
        </>
      ) : (
        <>
          <div className="page__head">
            <h1 className="page__title">저장함</h1>
            {demo ? <span className="pill">데모 모드</span> : null}
          </div>
          {products.length === 0 ? (
            <section className="card empty" aria-live="polite">
              <div className="empty__icon">
                <HeartIcon size={28} />
              </div>
              <p className="empty__text">아직 담은 상품이 없어요. 아래 입력창에 상품 링크나 스크린샷을 넣어 보세요</p>
              <div className="empty__arrow">
                <ArrowDownIcon />
              </div>
            </section>
          ) : null}
          <FolderGrid
            folders={folders}
            mustBuy={mustBuy}
            trashCount={trashCount}
            highlight={highlight && "folder" in highlight ? highlight.folder : null}
          />
          {props.iosShortcutUrl ? <IosShortcutHint shortcutUrl={props.iosShortcutUrl} /> : null}
        </>
      )}

      {dragging ? (
        <div className="drop-overlay" aria-hidden="true">
          <p>여기에 놓으면 입력창에 들어가요</p>
        </div>
      ) : null}
      <Composer ref={composer} onAdded={(r) => void onAdded(r)} autoFocus={wantFocus} />
    </div>
  );
}
