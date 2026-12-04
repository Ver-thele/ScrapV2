"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { AddProductResponse, MainCategory, Product } from "@/domain/product";
import { fetchProducts } from "@/lib/clientApi";
import { folderHref, folderSummaries, sortForFolder, subcategoriesOf } from "@/lib/productView";
import { Composer, type ComposerHandle } from "./Composer";
import { FolderGrid } from "./FolderGrid";
import { ArrowDownIcon, ChevronLeftIcon, HeartIcon } from "./icons";
import { ProductCard } from "./ProductCard";
import { Toast, useToast } from "./Toast";

/** 담은 폴더·카드를 강조하는 시간. */
const HIGHLIGHT_MS = 2400;

type Highlight = { folder: MainCategory } | { card: string } | null;

/**
 * SPEC §8.1 저장함(/saved)과 폴더 안(/saved/[folder]). 하단 입력창으로 바로 담는다(§7.1).
 * 담기에 성공하면 목록을 다시 불러오고, 상품이 들어간 폴더(폴더 안이면 새 카드)를 잠깐 강조한다.
 */
export function SavedView(props: { folder: MainCategory | null; initialProducts: Product[]; demo: boolean }) {
  const { folder, demo } = props;
  const router = useRouter();
  const [products, setProducts] = useState<Product[]>(props.initialProducts);
  const [highlight, setHighlight] = useState<Highlight>(null);
  const [sub, setSub] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [wantFocus, setWantFocus] = useState(false);
  const composer = useRef<ComposerHandle>(null);
  const { toast, show, hide } = useToast();

  const load = useCallback(async () => {
    try {
      setProducts(await fetchProducts());
    } catch (e) {
      show({ text: e instanceof Error ? e.message : "목록을 불러오지 못했어요.", error: true });
    }
  }, [show]);

  // 서버가 새 목록을 주면(같은 화면으로 다시 이동 등) 그것을 쓴다
  useEffect(() => {
    setProducts(props.initialProducts);
  }, [props.initialProducts]);

  useEffect(() => setSub(null), [folder]);

  // 강조는 잠깐만
  useEffect(() => {
    if (!highlight) return;
    const t = setTimeout(() => setHighlight(null), HIGHLIGHT_MS);
    const id = "folder" in highlight ? `folder-${highlight.folder}` : `card-${highlight.card}`;
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    return () => clearTimeout(t);
  }, [highlight]);

  const inFolder = useMemo(
    () => (folder ? sortForFolder(products.filter((p) => p.category.main === folder)) : []),
    [products, folder],
  );
  const folders = useMemo(() => folderSummaries(products), [products]);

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
  const onDeleted = useCallback(
    (p: Product) => {
      setProducts((prev) => prev.filter((x) => x.id !== p.id));
      show({ text: "휴지통으로 옮겼어요" });
    },
    [show],
  );
  const onMessage = useCallback((text: string) => show({ text, error: true }), [show]);

  const subs = folder ? subcategoriesOf(folder, inFolder) : [];
  const shown = sub ? inFolder.filter((p) => p.category.sub === sub) : inFolder;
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
            <h1 className="page__title">{folder}</h1>
            <p className="page__count">
              {inFolder.length}개 · 결정 대기 {pending}개
            </p>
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
          <div className="product-grid">
            {shown.map((p) => (
              <div key={p.id} id={`card-${p.id}`}>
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
          {folders.length > 0 ? (
            <FolderGrid folders={folders} highlight={highlight && "folder" in highlight ? highlight.folder : null} />
          ) : (
            <section className="card empty" aria-live="polite">
              <div className="empty__icon">
                <HeartIcon size={28} />
              </div>
              <p className="empty__text">아직 담은 상품이 없어요. 아래 입력창에 상품 링크나 스크린샷을 넣어 보세요</p>
              <div className="empty__arrow">
                <ArrowDownIcon />
              </div>
            </section>
          )}
        </>
      )}

      {dragging ? (
        <div className="drop-overlay" aria-hidden="true">
          <p>여기에 놓으면 입력창에 들어가요</p>
        </div>
      ) : null}
      <Toast toast={toast} onClose={hide} />
      <Composer ref={composer} onAdded={(r) => void onAdded(r)} autoFocus={wantFocus} />
    </div>
  );
}
