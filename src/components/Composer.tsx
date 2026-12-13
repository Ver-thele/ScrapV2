"use client";

import { useEffect, useImperativeHandle, useRef, useState, type Ref } from "react";
import type { AddProductResponse } from "@/domain/product";
import { addLinkWithDevice } from "@/lib/addLinkFlow";
import { addScreenshot } from "@/lib/clientApi";
import { compressImage } from "@/lib/compressImage";
import { getNativeClient } from "@/lib/nativeBridge";
import { useKeyboardInset } from "@/lib/useKeyboardInset";
import { ClipIcon, SendIcon, XIcon } from "./icons";

/** 텍스트 속 첫 http(s) 링크. */
const URL_RE = /https?:\/\/[^\s]+/;

export type ComposerHandle = { addFiles: (files: FileList | File[]) => void; focus: () => void };

type Attached = { file: File; src: string };

/**
 * SPEC §7.1 저장함 하단 입력창. 동작은 이전 InputView 그대로:
 * 텍스트 속 첫 링크, 이미지 첨부(버튼·드래그·붙여넣기, 여러 장), 미리보기·빼기,
 * Enter 전송(한글 조합 중 제외), "업로드 중" 팝업, 실패 문장 표시.
 * 평소에는 한 줄, 포커스하거나 이미지를 넣으면 위로 펼쳐진다.
 */
export function Composer(props: {
  ref?: Ref<ComposerHandle>;
  onAdded: (result: AddProductResponse) => void;
  autoFocus?: boolean;
}) {
  const { onAdded, autoFocus } = props;
  const [text, setText] = useState("");
  const [files, setFiles] = useState<Attached[]>([]);
  const [error, setError] = useState("");
  const [focused, setFocused] = useState(false);
  const [sending, setSending] = useState(false);
  // PAGE-6: 앱이 기기에서 상품 페이지를 읽는 중
  const [readingPage, setReadingPage] = useState(false);
  const taRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const filesRef = useRef<Attached[]>([]);
  filesRef.current = files;
  const keyboard = useKeyboardInset();

  function addFiles(list: FileList | File[] | null) {
    const images = Array.from(list ?? []).filter((f) => f.type.startsWith("image/"));
    if (!images.length) {
      if (list && Array.from(list).length) setError("이미지 파일만 올릴 수 있어요.");
      return;
    }
    setError("");
    setFiles((prev) => [...prev, ...images.map((file) => ({ file, src: URL.createObjectURL(file) }))]);
  }

  useImperativeHandle(props.ref, () => ({ addFiles, focus: () => taRef.current?.focus() }));

  useEffect(() => {
    if (autoFocus) taRef.current?.focus();
  }, [autoFocus]);

  // 글이 길어지면 입력칸을 키운다(최대 160px)
  useEffect(() => {
    const ta = taRef.current;
    if (!ta) return;
    ta.style.height = "auto";
    ta.style.height = `${Math.min(ta.scrollHeight, 160)}px`;
  }, [text]);

  useEffect(() => () => filesRef.current.forEach((f) => URL.revokeObjectURL(f.src)), []);

  function removeAt(i: number) {
    setFiles((prev) => {
      const target = prev[i];
      if (target) URL.revokeObjectURL(target.src);
      return prev.filter((_, j) => j !== i);
    });
  }

  async function submit() {
    if (sending) return;
    const trimmed = text.trim();
    const url = trimmed.match(URL_RE)?.[0];
    if (!url && !files.length) {
      setError(trimmed ? "상품 링크가 보이지 않아요. https:// 로 시작하는 링크를 붙여넣어 주세요." : "상품 링크나 스크린샷을 넣어 주세요.");
      taRef.current?.focus();
      return;
    }
    setSending(true);
    setError("");
    try {
      if (url) {
        const result = await addLinkWithDevice(url, { native: getNativeClient(), onReadingPage: () => setReadingPage(true) });
        setText("");
        onAdded(result);
      }
      // 한 장씩 보내고, 성공한 것은 바로 미리보기에서 뺀다(실패하면 남은 것만 다시 보낼 수 있게)
      for (const item of [...files]) {
        const small = await compressImage(item.file);
        const result = await addScreenshot(small);
        URL.revokeObjectURL(item.src);
        setFiles((prev) => prev.filter((f) => f !== item));
        onAdded(result);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "담지 못했어요. 잠시 후 다시 시도해 주세요.");
    } finally {
      setSending(false);
      setReadingPage(false);
    }
  }

  const expanded = focused || files.length > 0 || text.includes("\n");

  return (
    <>
      <form
        className={"composer" + (expanded ? " composer--open" : "") + (keyboard ? " composer--keyboard" : "")}
        style={keyboard ? ({ "--kb": `${keyboard}px` } as React.CSSProperties) : undefined}
        aria-label="상품 담기"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
        onFocus={() => setFocused(true)}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setFocused(false);
        }}
      >
        {error ? (
          <p className="composer__error" role="alert">
            {error}
          </p>
        ) : null}
        {files.length > 0 ? (
          <ul className="composer__thumbs" aria-label="첨부한 이미지">
            {files.map((f, i) => (
              <li className="composer__thumb" key={f.src}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={f.src} alt={`첨부 이미지 ${i + 1}`} />
                <button type="button" className="composer__thumb-x" aria-label={`첨부 이미지 ${i + 1} 빼기`} onClick={() => removeAt(i)} disabled={sending}>
                  <XIcon size={14} />
                </button>
              </li>
            ))}
          </ul>
        ) : null}
        <div className="composer__row">
          <button type="button" className="icon-btn" aria-label="사진 첨부" onClick={() => fileRef.current?.click()} disabled={sending}>
            <ClipIcon />
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            multiple
            hidden
            onChange={(e) => {
              addFiles(e.target.files);
              e.target.value = "";
            }}
          />
          <label className="visually-hidden" htmlFor="composer-input">
            상품 링크
          </label>
          <textarea
            ref={taRef}
            id="composer-input"
            className="composer__input"
            rows={1}
            value={text}
            enterKeyHint="send"
            placeholder="상품 링크를 붙여넣거나 스크린샷을 올려 주세요"
            onChange={(e) => {
              setText(e.target.value);
              if (error) setError("");
            }}
            onPaste={(e) => {
              if (e.clipboardData.files.length) {
                e.preventDefault();
                addFiles(e.clipboardData.files);
              }
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                void submit();
              }
            }}
          />
          <button type="submit" className="icon-btn icon-btn--primary" aria-label="담기" disabled={sending}>
            <SendIcon />
          </button>
        </div>
      </form>
      {sending ? <UploadingPopup readingPage={readingPage} /> : null}
    </>
  );
}

/** 링크·스크린샷 분석 중 팝업. */
function UploadingPopup({ readingPage }: { readingPage: boolean }) {
  return (
    <div className="upload-dim" role="alertdialog" aria-modal="true" aria-live="polite" aria-labelledby="upload-title">
      <div className="upload-pop">
        <div className="upload-spin" aria-hidden="true" />
        <h2 id="upload-title" className="upload-pop__title">
          {readingPage ? "상품 페이지를 읽는 중이에요" : "업로드 중…"}
        </h2>
        <p className="upload-pop__desc">
          {readingPage ? "쇼핑몰이 링크 읽기를 막고 있어서 이 폰에서 직접 읽고 있어요." : "상품 정보를 읽고 있어요."}
          <br />
          잠시만 기다려 주세요.
        </p>
      </div>
    </div>
  );
}
