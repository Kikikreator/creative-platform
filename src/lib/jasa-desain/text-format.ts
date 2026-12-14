import type { ClipboardEvent } from "react";

/**
 * Normalize clipboard text without destroying intentional list markers or line breaks.
 * Numbering (1., 2.) and bullet characters (•, -, *) are deliberately preserved.
 */
export function normalizePastedText(value: string) {
  return value
    .replace(/\r\n?/g, "\n")
    .replace(/\u00a0/g, " ")
    .replace(/[\u200B-\u200D\uFEFF]/g, "")
    .split("\n")
    .map((line) => line.replace(/[ \t]+$/g, ""))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function htmlClipboardToText(html: string) {
  if (typeof DOMParser === "undefined") return "";
  const document = new DOMParser().parseFromString(html, "text/html");
  document.querySelectorAll("ol").forEach((list) => {
    Array.from(list.children).forEach((item, index) => {
      item.insertBefore(document.createTextNode(`${index + 1}. `), item.firstChild);
    });
  });
  document.querySelectorAll("ul").forEach((list) => {
    Array.from(list.children).forEach((item) => {
      item.insertBefore(document.createTextNode("• "), item.firstChild);
    });
  });
  return document.body.innerText || document.body.textContent || "";
}

/** Paste as plain text while retaining readable paragraphs, numbering and bullets. */
export function pasteFormattedText(
  event: ClipboardEvent<HTMLTextAreaElement>,
  currentValue: string,
  setValue: (value: string) => void,
  maxLength = 3000,
) {
  const plainText = event.clipboardData.getData("text/plain");
  const htmlText = event.clipboardData.getData("text/html");
  const normalized = normalizePastedText(plainText || htmlClipboardToText(htmlText));
  if (!normalized) return;

  event.preventDefault();
  const textarea = event.currentTarget;
  const start = textarea.selectionStart ?? currentValue.length;
  const end = textarea.selectionEnd ?? start;
  const remaining = Math.max(0, maxLength - (currentValue.length - (end - start)));
  const insertion = normalized.slice(0, remaining);
  const nextValue = `${currentValue.slice(0, start)}${insertion}${currentValue.slice(end)}`;
  setValue(nextValue);

  const caret = start + insertion.length;
  window.requestAnimationFrame(() => {
    textarea.setSelectionRange(caret, caret);
  });
}

/** Uncontrolled textarea variant, used by native FormData forms. */
export function pasteFormattedTextUncontrolled(event: ClipboardEvent<HTMLTextAreaElement>, maxLength = 3000) {
  const plainText = event.clipboardData.getData("text/plain");
  const htmlText = event.clipboardData.getData("text/html");
  const normalized = normalizePastedText(plainText || htmlClipboardToText(htmlText));
  if (!normalized) return;
  event.preventDefault();
  const textarea = event.currentTarget;
  const start = textarea.selectionStart ?? textarea.value.length;
  const end = textarea.selectionEnd ?? start;
  const remaining = Math.max(0, maxLength - (textarea.value.length - (end - start)));
  const insertion = normalized.slice(0, remaining);
  textarea.setRangeText(insertion, start, end, "end");
}
