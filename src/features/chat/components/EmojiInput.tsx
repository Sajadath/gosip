"use client";

import {
  useEffect,
  useImperativeHandle,
  useRef,
  type ClipboardEvent,
  type KeyboardEvent,
  type Ref,
} from "react";
import { cn } from "@/lib/cn";
import { appleEmojiUrl, splitEmojiSegments } from "@/lib/emoji";

export interface EmojiInputHandle {
  focus: (options?: FocusOptions) => void;
  insertEmoji: (emoji: string, options?: { focus?: boolean }) => void;
  insertText: (text: string, options?: { focus?: boolean }) => void;
  insertMention: (username: string) => void;
  clear: () => void;
}

const MENTION_TRIGGER_RE = /(?:^|\s)@([a-zA-Z0-9_]{0,24})$/;

function detectMentionAtRange(root: HTMLElement, range: Range | null): { query: string; textNode: Text; startOffset: number; endOffset: number } | null {
  if (!range || !range.collapsed || !root.contains(range.startContainer)) return null;
  if (range.startContainer.nodeType !== Node.TEXT_NODE) return null;
  const textNode = range.startContainer as Text;
  const before = textNode.data.slice(0, range.startOffset);
  const match = MENTION_TRIGGER_RE.exec(before);
  if (!match) return null;
  const query = match[1];
  const atIndex = before.lastIndexOf("@");
  if (atIndex === -1) return null;
  return { query, textNode, startOffset: atIndex, endOffset: range.startOffset };
}

function createAppleEmojiElement(emoji: string): HTMLImageElement {
  const img = document.createElement("img");
  img.src = appleEmojiUrl(emoji);
  img.alt = emoji;
  img.dataset.emoji = emoji;
  img.draggable = false;
  img.decoding = "async";
  img.className = "composer-apple-emoji";
  img.onerror = () => {
    // Graceful fallback to Unicode text node if an unknown emoji artwork isn't available
    const textNode = document.createTextNode(emoji);
    img.replaceWith(textNode);
  };
  return img;
}

function appendTextWithAppleEmojis(target: Node, text: string) {
  const lines = text.split("\n");
  for (let lineIdx = 0; lineIdx < lines.length; lineIdx++) {
    if (lineIdx > 0) {
      target.appendChild(document.createElement("br"));
    }
    const line = lines[lineIdx];
    if (!line) continue;
    const segments = splitEmojiSegments(line);
    for (const seg of segments) {
      if (seg.type === "emoji") {
        target.appendChild(createAppleEmojiElement(seg.value));
      } else {
        target.appendChild(document.createTextNode(seg.value));
      }
    }
  }
}

/** Populates the contenteditable DOM from a plain Unicode string using Apple emoji <img> nodes. */
function renderValueIntoEditor(root: HTMLElement, value: string) {
  root.replaceChildren();
  if (!value) return;
  const frag = document.createDocumentFragment();
  appendTextWithAppleEmojis(frag, value);
  if (value.endsWith("\n")) {
    const sentinel = document.createElement("br");
    sentinel.dataset.sentinel = "true";
    frag.appendChild(sentinel);
  }
  root.appendChild(frag);
}

function isBlockTag(tag: string) {
  return tag === "DIV" || tag === "P" || tag === "LI";
}

function serializeNodes(container: Node, isRoot: boolean): string {
  const nodes = Array.from(container.childNodes);
  let out = "";

  for (let i = 0; i < nodes.length; i++) {
    const node = nodes[i];
    if (node.nodeType === Node.TEXT_NODE) {
      out += (node.textContent ?? "").replace(/\u200B/g, "");
      continue;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) continue;
    const el = node as HTMLElement;
    const tag = el.tagName;

    if (tag === "IMG") {
      out += el.dataset.emoji ?? el.getAttribute("alt") ?? "";
      continue;
    }

    if (tag === "BR") {
      if (el.dataset.sentinel === "true") continue;
      // Ignore single trailing browser-placeholder <br> when container has no other content
      if (nodes.length === 1 && !isRoot) continue;
      if (isRoot && nodes.length === 1) continue;
      out += "\n";
      continue;
    }

    if (isBlockTag(tag)) {
      if (i > 0) {
        const prev = nodes[i - 1];
        const prevIsBlock = prev.nodeType === Node.ELEMENT_NODE && isBlockTag((prev as HTMLElement).tagName);
        if (prevIsBlock || !out.endsWith("\n")) {
          out += "\n";
        }
      }
      out += serializeNodes(el, false);
      continue;
    }

    out += serializeNodes(el, false);
  }

  return out;
}

/** Converts the editor DOM back into clean plain Unicode text (with native Unicode emojis). */
function serializeEditor(root: HTMLElement): string {
  // Normalize browser orphan <br> left after Ctrl+A + Backspace
  if (
    root.childNodes.length === 1 &&
    root.firstChild?.nodeType === Node.ELEMENT_NODE &&
    (root.firstChild as HTMLElement).tagName === "BR"
  ) {
    return "";
  }
  return serializeNodes(root, true);
}

/**
 * Scans Text nodes inside the editor and upgrades any newly typed OS emoji glyphs
 * into crisp Apple iOS <img> elements while preserving the exact user caret position.
 */
function upgradeOsEmojisInPlace(root: HTMLElement): boolean {
  const selection = window.getSelection();
  const activeRange =
    selection && selection.rangeCount > 0 && root.contains(selection.getRangeAt(0).startContainer)
      ? selection.getRangeAt(0)
      : null;

  const caretNode = activeRange?.startContainer ?? null;
  const caretOffset = activeRange?.startOffset ?? 0;

  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const textNodes: Text[] = [];
  let current = walker.nextNode();
  while (current) {
    textNodes.push(current as Text);
    current = walker.nextNode();
  }

  let mutated = false;
  let nextCaretTarget: { node: Node; offset: number; after?: boolean } | null = null;

  for (const textNode of textNodes) {
    const raw = textNode.data;
    if (!raw) continue;
    const segments = splitEmojiSegments(raw);
    const hasEmoji = segments.some((s) => s.type === "emoji");
    if (!hasEmoji) continue;

    mutated = true;
    const isCaretHere = textNode === caretNode;
    const frag = document.createDocumentFragment();
    let consumed = 0;

    for (const seg of segments) {
      const segStart = consumed;
      const segEnd = consumed + seg.value.length;
      consumed = segEnd;

      if (seg.type === "emoji") {
        const img = createAppleEmojiElement(seg.value);
        frag.appendChild(img);
        if (isCaretHere && !nextCaretTarget && caretOffset >= segStart && caretOffset <= segEnd) {
          nextCaretTarget = { node: img, offset: 0, after: true };
        }
      } else {
        const tn = document.createTextNode(seg.value);
        frag.appendChild(tn);
        if (isCaretHere && !nextCaretTarget && caretOffset >= segStart && caretOffset <= segEnd) {
          nextCaretTarget = { node: tn, offset: caretOffset - segStart };
        }
      }
    }

    textNode.replaceWith(frag);
  }

  if (mutated && nextCaretTarget && selection) {
    const nextRange = document.createRange();
    if (nextCaretTarget.after) {
      nextRange.setStartAfter(nextCaretTarget.node);
    } else {
      nextRange.setStart(nextCaretTarget.node, nextCaretTarget.offset);
    }
    nextRange.collapse(true);
    selection.removeAllRanges();
    selection.addRange(nextRange);
  }

  return mutated;
}

function cloneRangeIfInside(root: HTMLElement): Range | null {
  const selection = window.getSelection();
  if (!selection || selection.rangeCount === 0) return null;
  const range = selection.getRangeAt(0);
  if (!root.contains(range.startContainer) || !root.contains(range.endContainer)) return null;
  return range.cloneRange();
}

function getEndRange(root: HTMLElement): Range {
  const range = document.createRange();
  // Position before any trailing sentinel <br>
  const last = root.lastChild;
  if (last && last.nodeType === Node.ELEMENT_NODE && (last as HTMLElement).dataset.sentinel === "true") {
    range.setStartBefore(last);
  } else {
    range.selectNodeContents(root);
    range.collapse(false);
  }
  return range;
}

export function EmojiInput({
  value,
  onChange,
  onSubmit,
  onEscape,
  onKeyDownIntercept,
  onMentionQuery,
  onPasteFiles,
  placeholder,
  placeholderClassName,
  ariaLabel,
  coarsePointer,
  className,
  ref,
}: {
  value: string;
  onChange: (next: string) => void;
  onSubmit: () => void;
  onEscape?: () => void;
  onKeyDownIntercept?: (event: KeyboardEvent<HTMLDivElement>) => boolean;
  onMentionQuery?: (query: string | null) => void;
  onPasteFiles?: (files: File[]) => void;
  placeholder: string;
  placeholderClassName?: string;
  ariaLabel: string;
  coarsePointer: boolean;
  className?: string;
  ref?: Ref<EmojiInputHandle>;
}) {
  const editorRef = useRef<HTMLDivElement>(null);
  const lastValueRef = useRef<string>(value);
  const savedRangeRef = useRef<Range | null>(null);
  const composingRef = useRef(false);

  // Sync external value changes (room switch, clear on send, entering Edit mode, dropped text)
  useEffect(() => {
    const el = editorRef.current;
    if (!el) return;
    if (value === lastValueRef.current && serializeEditor(el) === value) return;
    lastValueRef.current = value;
    renderValueIntoEditor(el, value);
    savedRangeRef.current = null;
  }, [value]);

  // Track caret/selection whenever user moves cursor inside the editor
  useEffect(() => {
    const onSelectionChange = () => {
      const el = editorRef.current;
      if (!el) return;
      const cloned = cloneRangeIfInside(el);
      if (cloned) {
        savedRangeRef.current = cloned;
        if (onMentionQuery) {
          const hit = detectMentionAtRange(el, cloned);
          onMentionQuery(hit ? hit.query : null);
        }
      }
    };
    document.addEventListener("selectionchange", onSelectionChange);
    return () => document.removeEventListener("selectionchange", onSelectionChange);
  }, [onMentionQuery]);

  const emitChange = (el: HTMLElement) => {
    const next = serializeEditor(el);
    // Clean up browser orphan <br> so empty state stays spotless
    if (next === "" && el.childNodes.length > 0) {
      el.replaceChildren();
    }
    if (next !== lastValueRef.current) {
      lastValueRef.current = next;
      onChange(next);
    }
  };

  const insertFragmentAtCaret = (
    buildFragment: () => { fragment: DocumentFragment; lastNode: Node | null },
    options?: { focus?: boolean },
  ) => {
    const el = editorRef.current;
    if (!el) return;

    // Remove trailing sentinel <br> if we're inserting right before/after it and it's no longer needed
    let range = cloneRangeIfInside(el) ?? savedRangeRef.current;
    if (!range || !el.contains(range.startContainer) || !el.contains(range.endContainer)) {
      range = getEndRange(el);
    }

    range.deleteContents();
    const { fragment, lastNode } = buildFragment();
    range.insertNode(fragment);

    const nextRange = document.createRange();
    if (lastNode && el.contains(lastNode)) {
      nextRange.setStartAfter(lastNode);
    } else {
      nextRange.selectNodeContents(el);
      nextRange.collapse(false);
    }
    nextRange.collapse(true);
    savedRangeRef.current = nextRange.cloneRange();

    if (options?.focus) {
      el.focus({ preventScroll: true });
      const selection = window.getSelection();
      if (selection) {
        selection.removeAllRanges();
        selection.addRange(nextRange);
      }
    } else {
      // Update DOM selection only if the editor already has focus
      if (document.activeElement === el) {
        const selection = window.getSelection();
        if (selection) {
          selection.removeAllRanges();
          selection.addRange(nextRange);
        }
      }
    }

    // Keep newly inserted emoji visible if input is scrolling
    if (lastNode instanceof HTMLElement) {
      lastNode.scrollIntoView({ block: "nearest", inline: "nearest" });
    }

    emitChange(el);
  };

  useImperativeHandle(ref, () => ({
    focus: (options?: FocusOptions) => {
      const el = editorRef.current;
      if (!el) return;
      el.focus(options);
      const selection = window.getSelection();
      if (!selection) return;
      const range =
        savedRangeRef.current && el.contains(savedRangeRef.current.startContainer)
          ? savedRangeRef.current.cloneRange()
          : getEndRange(el);
      selection.removeAllRanges();
      selection.addRange(range);
    },
    insertEmoji: (emoji: string, options?: { focus?: boolean }) => {
      insertFragmentAtCaret(() => {
        const fragment = document.createDocumentFragment();
        const img = createAppleEmojiElement(emoji);
        fragment.appendChild(img);
        return { fragment, lastNode: img };
      }, options);
    },
    insertText: (text: string, options?: { focus?: boolean }) => {
      if (!text) return;
      insertFragmentAtCaret(() => {
        const fragment = document.createDocumentFragment();
        appendTextWithAppleEmojis(fragment, text);
        const lastNode = fragment.lastChild;
        return { fragment, lastNode };
      }, options);
    },
    insertMention: (username: string) => {
      const el = editorRef.current;
      if (!el) return;
      const range = cloneRangeIfInside(el) ?? savedRangeRef.current;
      const hit = detectMentionAtRange(el, range);
      const replacement = `@${username} `;

      if (hit) {
        const { textNode, startOffset, endOffset } = hit;
        const before = textNode.data.slice(0, startOffset);
        const after = textNode.data.slice(endOffset);
        textNode.data = `${before}${replacement}${after}`;
        const nextOffset = startOffset + replacement.length;
        const nextRange = document.createRange();
        nextRange.setStart(textNode, nextOffset);
        nextRange.collapse(true);
        savedRangeRef.current = nextRange.cloneRange();
        el.focus({ preventScroll: true });
        const selection = window.getSelection();
        if (selection) {
          selection.removeAllRanges();
          selection.addRange(nextRange);
        }
        onMentionQuery?.(null);
        emitChange(el);
        return;
      }

      insertFragmentAtCaret(
        () => {
          const fragment = document.createDocumentFragment();
          const tn = document.createTextNode(replacement);
          fragment.appendChild(tn);
          return { fragment, lastNode: tn };
        },
        { focus: true },
      );
      onMentionQuery?.(null);
    },
    clear: () => {
      const el = editorRef.current;
      if (!el) return;
      el.replaceChildren();
      savedRangeRef.current = null;
      lastValueRef.current = "";
      onMentionQuery?.(null);
    },
  }));

  const insertLineBreak = () => {
    const el = editorRef.current;
    if (!el) return;
    let range = cloneRangeIfInside(el) ?? savedRangeRef.current ?? getEndRange(el);
    if (!el.contains(range.startContainer)) range = getEndRange(el);

    range.deleteContents();
    const br = document.createElement("br");
    range.insertNode(br);

    // Ensure there is a sentinel <br> if this line break is at the very end so the caret visually drops to the new line
    const atEnd = !br.nextSibling || (br.nextSibling.nodeType === Node.TEXT_NODE && !br.nextSibling.textContent);
    if (atEnd) {
      const existingSentinel = el.querySelector('br[data-sentinel="true"]');
      if (existingSentinel) existingSentinel.remove();
      const sentinel = document.createElement("br");
      sentinel.dataset.sentinel = "true";
      br.after(sentinel);
    }

    const nextRange = document.createRange();
    nextRange.setStartAfter(br);
    nextRange.collapse(true);
    savedRangeRef.current = nextRange.cloneRange();

    const selection = window.getSelection();
    if (selection) {
      selection.removeAllRanges();
      selection.addRange(nextRange);
    }
    emitChange(el);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.nativeEvent.isComposing || composingRef.current) return;

    if (onKeyDownIntercept?.(event)) return;
    if(event.ctrlKey||event.metaKey){
      const mark:Record<string,string>={b:"**",i:"*",u:"__",e:"`"}
      const token=mark[event.key.toLowerCase()]
      const selected=window.getSelection()?.toString()
      if(token&&selected){
        event.preventDefault()
        document.execCommand("insertText",false,token+selected+token)
        return
      }
    }

    if (event.key === "Escape") {
      event.preventDefault();
      onEscape?.();
      return;
    }

    if (event.key === "Enter") {
      const shouldSend = event.ctrlKey || event.metaKey || (!event.shiftKey && !coarsePointer);
      event.preventDefault();
      if (shouldSend) {
        onSubmit();
      } else {
        insertLineBreak();
      }
    }
  };

  const handleInput = () => {
    const el = editorRef.current;
    if (!el || composingRef.current) return;
    // Remove stale sentinel <br> once inline content exists before it
    const sentinels = el.querySelectorAll('br[data-sentinel="true"]');
    for (const s of sentinels) {
      const prev = s.previousSibling;
      const precededByBr = prev?.nodeType === Node.ELEMENT_NODE && (prev as HTMLElement).tagName === "BR";
      if (s !== el.lastChild || !precededByBr) s.remove();
    }
    upgradeOsEmojisInPlace(el);
    const currentRange = cloneRangeIfInside(el);
    savedRangeRef.current = currentRange;
    if (onMentionQuery) {
      const hit = detectMentionAtRange(el, currentRange);
      onMentionQuery(hit ? hit.query : null);
    }
    emitChange(el);
  };

  const handlePaste = (event: ClipboardEvent<HTMLDivElement>) => {
    const files = [...event.clipboardData.items]
      .filter((item) => item.kind === "file")
      .map((item) => item.getAsFile())
      .filter((file): file is File => !!file);

    if (files.length > 0 && onPasteFiles) {
      event.preventDefault();
      onPasteFiles(files);
      return;
    }

    const plain = event.clipboardData.getData("text/plain");
    event.preventDefault();
    if (!plain) return;

    const normalized = plain.replace(/\r\n?/g, "\n");
    insertFragmentAtCaret(
      () => {
        const fragment = document.createDocumentFragment();
        appendTextWithAppleEmojis(fragment, normalized);
        const lastNode = fragment.lastChild;
        return { fragment, lastNode };
      },
      { focus: true },
    );
  };

  const handleCopyOrCut = (event: ClipboardEvent<HTMLDivElement>, isCut: boolean) => {
    const el = editorRef.current;
    const selection = window.getSelection();
    if (!el || !selection || selection.rangeCount === 0 || selection.isCollapsed) return;
    const range = selection.getRangeAt(0);
    if (!el.contains(range.startContainer)) return;

    event.preventDefault();
    const wrapper = document.createElement("div");
    wrapper.appendChild(range.cloneContents());
    const text = serializeNodes(wrapper, true);
    event.clipboardData.setData("text/plain", text);

    if (isCut) {
      range.deleteContents();
      range.collapse(true);
      savedRangeRef.current = range.cloneRange();
      emitChange(el);
    }
  };

  return (
    <div className="relative min-w-0 flex-1">
      {!value && (
        <span
          aria-hidden="true"
          className={cn(
            "pointer-events-none absolute inset-x-1 top-1.5 select-none truncate text-[15px] leading-6 text-subtle",
            placeholderClassName,
          )}
        >
          {placeholder}
        </span>
      )}
      <div
        ref={editorRef}
        role="textbox"
        aria-multiline="true"
        aria-label={ariaLabel}
        contentEditable
        suppressContentEditableWarning
        spellCheck
        dir="auto"
        enterKeyHint={coarsePointer ? "enter" : "send"}
        onInput={handleInput}
        onKeyDown={handleKeyDown}
        onPaste={handlePaste}
        onCopy={(event) => handleCopyOrCut(event, false)}
        onCut={(event) => handleCopyOrCut(event, true)}
        onCompositionStart={() => {
          composingRef.current = true;
        }}
        onCompositionEnd={() => {
          composingRef.current = false;
          handleInput();
        }}
        className={cn(
          "min-h-9 max-h-[176px] w-full overflow-y-auto whitespace-pre-wrap break-words [overflow-wrap:anywhere] bg-transparent px-1 py-1.5 text-[15px] leading-6 text-ink outline-none",
          className,
        )}
      />
    </div>
  );
}
