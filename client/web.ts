import { Platform } from "react-native";
import { FormatterError } from "../shared/errors";

// DOM access stays in this web-only adapter; no daemon clipboard fallback.
declare const navigator: { clipboard?: { readText(): Promise<string> } };
export async function readClipboardText(): Promise<string> {
  if (Platform.OS !== "web") throw new FormatterError("clipboardNative");
  if (typeof navigator === "undefined" || !navigator.clipboard?.readText) {
    throw new FormatterError("clipboardUnavailable");
  }
  try { return await navigator.clipboard.readText(); }
  catch { throw new FormatterError("clipboardDenied"); }
}

interface WebElement {
  addEventListener(name: string, handler: (event: WebEvent) => void, capture?: boolean): void;
  removeEventListener(name: string, handler: (event: WebEvent) => void, capture?: boolean): void;
  getBoundingClientRect(): { left: number; top: number; width: number; height: number };
  contains(element: WebElement): boolean;
  closest(selector: string): WebElement | null;
  getAttribute(name: string): string | null;
  querySelector(selector: string): WebElement | null;
  focus(): void;
}
interface WebEvent {
  target: WebElement | null;
  clientX: number;
  clientY: number;
  key?: string;
  preventDefault(): void;
}
interface MirrorElement {
  style: Record<string, string>;
  textContent: string | null;
  appendChild(child: unknown): unknown;
  remove(): void;
  getBoundingClientRect(): { top: number; left: number; width: number; height: number };
}
declare const document: Pick<WebElement, "addEventListener" | "removeEventListener"> & {
  activeElement?: WebElement | null;
  createElement?: (tag: string) => MirrorElement;
  createTextNode?: (text: string) => unknown;
  createRange?: () => WebRange;
  body?: { appendChild(child: unknown): unknown };
};
declare const window: { getComputedStyle(element: unknown): Record<string, string> };
export type JsonContextMenuRequest = { line: number; x: number; y: number };

/** Delegate right clicks through a React Native Web root; native uses long-press. */
export function bindJsonContextMenu(root: unknown, open: (request: JsonContextMenuRequest) => void, close: () => void): () => void {
  if (Platform.OS !== "web" || !root) return () => {};
  const element = root as WebElement;
  if (typeof element.addEventListener !== "function") return () => {};
  const context = (event: WebEvent) => {
    const row = event.target?.closest?.('[id^="paseo-json-node-"]');
    if (!row || !element.contains(row)) return;
    const line = Number(row.getAttribute("id")?.replace("paseo-json-node-", ""));
    if (!Number.isInteger(line)) return;
    event.preventDefault();
    const rect = element.getBoundingClientRect();
    open({ line, x: event.clientX - rect.left, y: event.clientY - rect.top });
  };
  const key = (event: WebEvent) => {
    if (event.key === "Escape") { close(); return; }
    const row = event.target?.closest?.('[id^="paseo-json-copy-"]');
    if (!row || !element.contains(row)) return;
    const ids = ["path", "value", "json"];
    const current = ids.indexOf(row.getAttribute("id")?.replace("paseo-json-copy-", "") ?? "");
    const next = event.key === "ArrowDown" ? (current + 1) % 3 : event.key === "ArrowUp" ? (current + 2) % 3 :
      event.key === "Home" ? 0 : event.key === "End" ? 2 : -1;
    if (next >= 0) { event.preventDefault(); element.querySelector(`[id="paseo-json-copy-${ids[next]}"]`)?.focus(); }
  };
  const outside = (event: WebEvent) => { if (event.target && !element.contains(event.target)) close(); };
  element.addEventListener("contextmenu", context);
  element.addEventListener("wheel", close);
  document.addEventListener("keydown", key);
  document.addEventListener("pointerdown", outside);
  return () => {
    element.removeEventListener("contextmenu", context);
    element.removeEventListener("wheel", close);
    document.removeEventListener("keydown", key);
    document.removeEventListener("pointerdown", outside);
  };
}

export function focusJsonMenu(root: unknown): void {
  if (Platform.OS === "web" && root) (root as WebElement).querySelector('[id="paseo-json-copy-path"]')?.focus();
}

/** Pointer clicks can retain DOM focus; only keyboard focus needs visible chrome. */
export function isKeyboardFocus(target: unknown): boolean {
  if (Platform.OS !== "web" || !target || typeof target !== "object") return false;
  const element = target as { matches?: (selector: string) => boolean };
  try { return element.matches?.(":focus-visible") ?? false; }
  catch { return false; }
}

interface FindEvent extends WebEvent { metaKey?: boolean; ctrlKey?: boolean; altKey?: boolean; shiftKey?: boolean; stopPropagation?(): void }
type FindRoot = WebElement & { getBoundingClientRect(): { left: number; top: number; width: number; height: number } };
const findOwners = new Map<FindRoot, () => boolean>();
let lastFindOwner: FindRoot | undefined;
const findKey = (event: WebEvent) => {
  const key = event as FindEvent;
  if (key.key?.toLowerCase() !== "f" || !(key.metaKey || key.ctrlKey) || key.altKey || key.shiftKey) return;
  const owners = [...findOwners.keys()].filter((owner) => {
    const rect = owner.getBoundingClientRect(); return rect.width > 0 && rect.height > 0;
  });
  const matched = owners.filter((owner) => event.target && owner.contains(event.target)).reduce<FindRoot | undefined>(
    (candidate, owner) => !candidate || candidate.contains(owner) ? owner : candidate, undefined);
  const outsideInput = !matched && event.target?.closest?.('input,textarea,[contenteditable="true"]');
  if (outsideInput) return;
  const owner = matched ?? (lastFindOwner && owners.includes(lastFindOwner) ? lastFindOwner : owners[0]);
  if (owner && findOwners.get(owner)?.()) { key.preventDefault(); key.stopPropagation?.(); lastFindOwner = owner; }
};

/** Route Find to the focused/last-used visible plugin surface, including split panes. */
export function bindJsonFindShortcut(root: unknown, open: () => boolean): () => void {
  if (Platform.OS !== "web" || !root) return () => {};
  const element = root as FindRoot;
  if (typeof element.addEventListener !== "function") return () => {};
  if (!findOwners.size) document.addEventListener("keydown", findKey, true);
  findOwners.set(element, open);
  const activate = (event?: WebEvent) => {
    const deeper = event?.target && [...findOwners.keys()].some((other) => other !== element && element.contains(other) && other.contains(event.target!));
    if (!deeper) lastFindOwner = element;
  };
  element.addEventListener("pointerdown", activate);
  element.addEventListener("focusin", activate);
  return () => {
    element.removeEventListener("pointerdown", activate); element.removeEventListener("focusin", activate);
    findOwners.delete(element);
    if (lastFindOwner === element) lastFindOwner = undefined;
    if (!findOwners.size) document.removeEventListener("keydown", findKey, true);
  };
}

export function bindJsonSearchKeys(input: unknown, navigate: (direction: number) => void, close: () => void, navigateOnEnter = true): () => void {
  if (Platform.OS !== "web" || !input) return () => {};
  const element = input as WebElement;
  const key = (event: WebEvent) => {
    if (event.key === "Enter" && navigateOnEnter) { event.preventDefault(); (event as FindEvent).stopPropagation?.(); navigate((event as FindEvent).shiftKey ? -1 : 1); }
    else if (event.key === "Escape") { event.preventDefault(); (event as FindEvent).stopPropagation?.(); close(); }
  };
  element.addEventListener("keydown", key);
  return () => element.removeEventListener("keydown", key);
}

/** Leave search/request fields' own undo/redo alone; route document edits to one history. */
export function bindJsonUndoShortcut(root: unknown, undo: () => boolean, redo?: () => boolean): () => void {
  if (Platform.OS !== "web" || !root) return () => {};
  const element = root as WebElement;
  if (typeof element.addEventListener !== "function") return () => {};
  const key = (event: WebEvent) => {
    const keyboard = event as FindEvent;
    if (keyboard.key?.toLowerCase() !== "z" || !(keyboard.metaKey || keyboard.ctrlKey) || keyboard.altKey) return;
    if (!event.target || !element.contains(event.target)) return;
    const field = event.target.closest?.('input,textarea,[contenteditable="true"]');
    if (field && field.getAttribute("data-testid") !== "paseo-json-source") return;
    if (keyboard.shiftKey ? redo?.() : undo()) { keyboard.preventDefault(); keyboard.stopPropagation?.(); }
  };
  document.addEventListener("keydown", key, true);
  return () => document.removeEventListener("keydown", key, true);
}

export function bindTableColumnGrip(root: unknown, adjust: (direction: number) => void): () => void {
  if (Platform.OS !== "web" || !root) return () => {};
  const element = root as WebElement & { style?: { cursor: string } };
  const previousCursor = element.style?.cursor;
  if (element.style) element.style.cursor = "col-resize";
  const key = (event: WebEvent) => {
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      event.preventDefault(); adjust(event.key === "ArrowLeft" ? -1 : 1);
    }
  };
  element.addEventListener("keydown", key);
  return () => {
    element.removeEventListener("keydown", key);
    if (element.style) element.style.cursor = previousCursor ?? "";
  };
}

interface SourceTextArea extends WebElement {
  value: string;
  selectionStart?: number;
  selectionEnd?: number;
  selectionDirection?: string;
  setSelectionRange(start: number, end: number): void;
  focus(options?: { preventScroll: boolean }): void;
  clientHeight: number;
  clientWidth: number;
  scrollTop: number;
  scrollLeft: number;
}

export type SourceActiveLine = { y: number; height: number };

export function paintSourceActiveLine(target: unknown, line: SourceActiveLine | null): void {
  if (Platform.OS !== "web" || !target) return;
  const element = target as { style?: { top: string; height: string; display: string } };
  if (!element.style) return;
  element.style.display = line ? "" : "none";
  if (line) { element.style.top = line.y + "px"; element.style.height = line.height + "px"; }
}

/** Measure the caret's visual row, including blank lines and soft wraps. */
export function bindSourceActiveLine(input: unknown, render: (line: SourceActiveLine | null) => void): () => void {
  if (Platform.OS !== "web" || !input || typeof window === "undefined" || !document.createElement || !document.createTextNode || !document.body) return () => {};
  const area = input as SourceTextArea;
  if (typeof area.addEventListener !== "function") return () => {};
  const mirror = document.createElement("div");
  const before = document.createTextNode("") as { textContent: string };
  const marker = document.createElement("span");
  marker.textContent = "\u200b";
  const after = document.createTextNode("") as { textContent: string };
  mirror.appendChild(before); mirror.appendChild(marker); mirror.appendChild(after);
  document.body.appendChild(mirror);
  let row: SourceActiveLine | null = null;
  let alive = true;
  let queued = false;
  const scroll = () => render(row && (!document.activeElement || document.activeElement === area)
    ? { y: row.y - area.scrollTop, height: row.height } : null);
  const measure = () => {
    if (document.activeElement && document.activeElement !== area) { render(null); return; }
    const computed = window.getComputedStyle(area);
    for (const property of ["fontFamily", "fontSize", "fontWeight", "fontStyle", "lineHeight", "letterSpacing", "tabSize",
      "paddingTop", "paddingRight", "paddingBottom", "paddingLeft", "textIndent", "textAlign"]) mirror.style[property] = computed[property];
    Object.assign(mirror.style, { position: "fixed", visibility: "hidden", pointerEvents: "none", left: "-10000px", top: "0",
      boxSizing: "border-box", width: area.clientWidth + "px", whiteSpace: area.getAttribute("wrap") === "off" ? "pre" : "pre-wrap", overflowWrap: "break-word" });
    const position = area.selectionDirection === "backward" ? area.selectionStart : area.selectionEnd ?? area.selectionStart;
    const caret = Math.min(area.value.length, Math.max(0, position ?? 0));
    before.textContent = area.value.slice(0, caret);
    after.textContent = area.value.slice(caret);
    const rect = marker.getBoundingClientRect(), origin = mirror.getBoundingClientRect();
    const scale = origin.width / area.clientWidth || 1;
    const height = parseFloat(computed.lineHeight) || 20;
    row = { y: (rect.top - origin.top) / scale - Math.max(0, (height - rect.height / scale) / 2), height };
    scroll();
  };
  // Let React consume the input event before a highlight update can restore its controlled value.
  const refresh = () => {
    if (queued) return;
    queued = true;
    queueMicrotask(() => { queued = false; if (alive) measure(); });
  };
  const select = (event: WebEvent) => { if (event.target === area || document.activeElement === area) refresh(); };
  const events = ["focus", "input", "keyup", "click", "select"];
  for (const event of events) area.addEventListener(event, refresh);
  area.addEventListener("scroll", scroll);
  const hide = () => render(null);
  area.addEventListener("blur", hide);
  document.addEventListener("selectionchange", select);
  const observer = typeof ResizeObserver !== "undefined" && ResizeObserver ? new ResizeObserver(measure) : undefined;
  observer?.observe(area);
  measure();
  return () => {
    alive = false;
    for (const event of events) area.removeEventListener(event, refresh);
    area.removeEventListener("scroll", scroll);
    area.removeEventListener("blur", hide);
    document.removeEventListener("selectionchange", select);
    observer?.disconnect(); mirror.remove();
  };
}

declare const ResizeObserver: undefined | (new (callback: () => void) => { observe(element: unknown): void; disconnect(): void });

export type SourceHighlightRect = { x: number; y: number; width: number; height: number; active: boolean };
type TextMatch = { start: number; end: number };
interface WebRange {
  setStart(node: unknown, offset: number): void;
  setEnd(node: unknown, offset: number): void;
  getClientRects(): ArrayLike<{ top: number; left: number; width: number; height: number }>;
}

/** Measure actual text ranges; render only small visible rectangles above the textarea. */
export function bindSourceHighlights(input: unknown, matches: readonly TextMatch[], active: number, render: (rects: SourceHighlightRect[]) => void): () => void {
  if (Platform.OS !== "web" || !input || typeof window === "undefined" || !document.createElement || !document.createTextNode || !document.createRange || !document.body) return () => {};
  const area = input as SourceTextArea;
  if (typeof area.addEventListener !== "function") return () => {};
  const mirror = document.createElement("div");
  const text = document.createTextNode(area.value + "\n");
  mirror.appendChild(text);
  const range = document.createRange();
  let boxes: SourceHighlightRect[] = [];
  const scroll = () => render(boxes.map((box) => ({ ...box, x: box.x - area.scrollLeft, y: box.y - area.scrollTop }))
    .filter((box) => box.y + box.height > 0 && box.y < area.clientHeight && box.x + box.width > 0 && box.x < area.clientWidth));
  const measure = () => {
    const computed = window.getComputedStyle(area);
    for (const property of ["fontFamily", "fontSize", "fontWeight", "fontStyle", "lineHeight", "letterSpacing", "tabSize",
      "paddingTop", "paddingRight", "paddingBottom", "paddingLeft", "textIndent", "textAlign"]) {
      mirror.style[property] = computed[property];
    }
    Object.assign(mirror.style, { position: "fixed", visibility: "hidden", pointerEvents: "none", left: "-10000px", top: "0",
      boxSizing: "border-box", width: area.clientWidth + "px", whiteSpace: area.getAttribute("wrap") === "off" ? "pre" : "pre-wrap", overflowWrap: "break-word" });
    const origin = mirror.getBoundingClientRect();
    const scale = origin.width / area.clientWidth || 1;
    boxes = [];
    matches.forEach((match, index) => {
      range.setStart(text, Math.min(match.start, area.value.length));
      range.setEnd(text, Math.min(match.end, area.value.length));
      for (const rect of Array.from(range.getClientRects())) if (rect.width && rect.height) boxes.push({
        x: (rect.left - origin.left) / scale, y: (rect.top - origin.top) / scale,
        width: rect.width / scale, height: rect.height / scale, active: index === active,
      });
    });
    scroll();
  };
  document.body.appendChild(mirror);
  measure();
  area.addEventListener("scroll", scroll);
  const observer = typeof ResizeObserver !== "undefined" && ResizeObserver ? new ResizeObserver(measure) : undefined;
  observer?.observe(area);
  return () => { area.removeEventListener("scroll", scroll); observer?.disconnect(); mirror.remove(); };
}

/** Select and reveal a source match, accounting for soft-wrapped textarea lines. */
export function revealSourceMatch(input: unknown, start: number, end: number, focus: boolean): void {
  if (Platform.OS !== "web" || !input) return;
  const area = input as SourceTextArea;
  if (typeof area.setSelectionRange !== "function") return;
  if (focus) area.focus({ preventScroll: true });
  area.setSelectionRange(start, end);
  if (!document.createElement || !document.createTextNode || !document.body || typeof window === "undefined") return;
  const mirror = document.createElement("div");
  try {
    const computed = window.getComputedStyle(area);
    for (const property of ["fontFamily", "fontSize", "fontWeight", "fontStyle", "lineHeight", "letterSpacing", "tabSize",
      "paddingTop", "paddingRight", "paddingBottom", "paddingLeft", "textIndent"]) {
      mirror.style[property] = computed[property];
    }
    Object.assign(mirror.style, { position: "fixed", visibility: "hidden", pointerEvents: "none", left: "-10000px", top: "0",
      boxSizing: "border-box", width: area.clientWidth + "px", whiteSpace: area.getAttribute("wrap") === "off" ? "pre" : "pre-wrap", overflowWrap: "break-word" });
    mirror.appendChild(document.createTextNode(area.value.slice(0, start)));
    const marker = document.createElement("span"); marker.textContent = area.value.slice(start, end) || " ";
    mirror.appendChild(marker); document.body.appendChild(mirror);
    const rect = marker.getBoundingClientRect(), origin = mirror.getBoundingClientRect();
    const scale = origin.width / area.clientWidth || 1;
    area.scrollTop = Math.max(0, (rect.top - origin.top) / scale - area.clientHeight / 3);
    area.scrollLeft = Math.max(0, (rect.left - origin.left) / scale - area.clientWidth / 3);
  } finally { mirror.remove(); }
}
