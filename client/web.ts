/** DOM 을 쓰는 코드는 이 파일과 tab-menu.ts 에만 둔다. 휴대폰 앱에서는 아무 일도 하지 않는다. */
import { Platform } from "react-native";

interface Rect { left: number; right: number; top: number; bottom: number }
interface El {
  style: { cssText: string; display: string; left: string; top: string };
  textContent: string | null;
  offsetWidth: number;
  offsetHeight: number;
  setAttribute(name: string, value: string): void;
  addEventListener(type: string, listener: (event: Ev) => void): void;
  contains(node: unknown): boolean;
  remove(): void;
}
interface InputEl {
  offsetWidth: number;
  tabIndex: number;
  value: string;
  focus(): void;
  setSelectionRange(start: number, end: number): void;
}
interface AreaEl { parentElement: AreaEl | null; querySelectorAll(selector: string): ArrayLike<InputEl> }
interface Ev { target: unknown; button?: number; preventDefault(): void }
interface NodeLike { parentElement: { closest(selector: string): unknown } | null; closest?(selector: string): unknown }
interface SelectionLike {
  isCollapsed: boolean;
  rangeCount: number;
  anchorNode: NodeLike | null;
  focusNode: NodeLike | null;
  toString(): string;
  getRangeAt(index: number): { getClientRects(): ArrayLike<Rect> };
}
interface Dom {
  document: {
    body: { appendChild(node: El): void };
    createElement(tag: string): El;
    getSelection(): SelectionLike | null;
    addEventListener(type: string, listener: (event: Ev) => void, capture?: boolean): void;
    removeEventListener(type: string, listener: (event: Ev) => void, capture?: boolean): void;
  };
  innerWidth: number;
  innerHeight: number;
}

const dom = Platform.OS === "web" ? (globalThis as unknown as Dom) : null;
const CHAT = '[data-testid="agent-chat-scroll"]';

const chatOf = (node: NodeLike | null) => (node?.closest ? node.closest(CHAT) : node?.parentElement?.closest(CHAT)) ?? null;

/** 시작과 끝이 같은 채팅의 메시지 영역 안에 있을 때만 선택으로 본다. */
function chatSelection(): SelectionLike | null {
  const selection = dom?.document.getSelection() ?? null;
  if (!selection || selection.isCollapsed || selection.rangeCount === 0) return null;
  const chat = chatOf(selection.anchorNode);
  return chat && chat === chatOf(selection.focusNode) && selection.toString().trim() ? selection : null;
}

export function selectedChatText(): string {
  return chatSelection()?.toString() ?? "";
}

/** 지금 선택한 글이 있는 채팅의 입력창을 찾아 두고, 부르면 그 입력창 끝에 커서를 둔다. */
export function chatInputFocuser(): () => void {
  let area = chatOf(chatSelection()?.anchorNode ?? null) as AreaEl | null;
  let input: InputEl | undefined;
  while (area && !input) {
    input = Array.from(area.querySelectorAll("textarea")).find((el) => el.offsetWidth > 0 && el.tabIndex >= 0);
    area = area.parentElement;
  }
  // 넣은 글이 화면에 반영된 뒤에 커서를 옮긴다.
  return () => {
    setTimeout(() => {
      input?.focus();
      input?.setSelectionRange(input.value.length, input.value.length);
    }, 50);
  };
}

export function watchChatSelection(options: { label: string; enabled(): boolean; onPress(): void }): () => void {
  if (!dom) return () => {};
  const { document } = dom;
  const button = document.createElement("button");
  button.textContent = options.label;
  button.setAttribute("type", "button");
  button.setAttribute("data-control-center", "quote");
  // 밝은 테마와 어두운 테마 양쪽에서 읽히도록 고정 색을 쓴다.
  button.style.cssText =
    "position:fixed;display:none;z-index:9999;padding:6px 10px;border:1px solid #555;border-radius:6px;background:#262626;color:#fff;font:500 12px system-ui,sans-serif;cursor:pointer;box-shadow:0 2px 8px rgba(0,0,0,.3)";
  document.body.appendChild(button);

  const hide = () => {
    button.style.display = "none";
  };
  const show = () => {
    const selection = chatSelection();
    if (!selection || !options.enabled()) return hide();
    const rects = selection.getRangeAt(0).getClientRects();
    const last = rects[rects.length - 1];
    if (!last) return hide();
    button.style.display = "block";
    const left = Math.min(Math.max(8, last.right - button.offsetWidth), dom.innerWidth - button.offsetWidth - 8);
    const top = Math.min(Math.max(8, last.bottom + 6), dom.innerHeight - button.offsetHeight - 8);
    button.style.left = `${left}px`;
    button.style.top = `${top}px`;
  };
  // 누르는 순간 선택이 풀리지 않게 한다.
  button.addEventListener("mousedown", (event) => event.preventDefault());
  button.addEventListener("click", () => {
    options.onPress();
    hide();
  });
  const onUp = (event: Ev) => {
    if (event.button === 0 && !button.contains(event.target)) setTimeout(show, 0);
  };
  const onDown = (event: Ev) => {
    if (!button.contains(event.target)) hide();
  };
  const onSelection = () => {
    if (!chatSelection()) hide();
  };
  document.addEventListener("mouseup", onUp, true);
  document.addEventListener("mousedown", onDown, true);
  document.addEventListener("selectionchange", onSelection);
  document.addEventListener("scroll", hide, true);
  document.addEventListener("keydown", hide, true);
  return () => {
    document.removeEventListener("mouseup", onUp, true);
    document.removeEventListener("mousedown", onDown, true);
    document.removeEventListener("selectionchange", onSelection);
    document.removeEventListener("scroll", hide, true);
    document.removeEventListener("keydown", hide, true);
    button.remove();
  };
}
