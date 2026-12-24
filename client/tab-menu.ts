/** 세션 탭의 우클릭 메뉴에 「제목 추천」을 넣는다. 메뉴용 플러그인 API 가 없어 DOM 에 붙인다. 휴대폰 앱에서는 아무 일도 하지 않는다. */
import type { PluginClientContext } from "@getpaseo/plugin/client";
import { Platform } from "react-native";
import { titlesRename, titlesSuggest } from "../shared/titles";

interface Style { cssText: string; background: string; opacity: string }
interface El {
  style: Style;
  dataset: Record<string, string | undefined>;
  textContent: string | null;
  innerHTML: string;
  disabled?: boolean;
  offsetWidth: number;
  offsetHeight: number;
  children: ArrayLike<El>;
  append(...nodes: (El | string)[]): void;
  replaceChildren(...nodes: El[]): void;
  after(node: El): void;
  cloneNode(deep: boolean): El;
  contains(node: unknown): boolean;
  closest(selector: string): El | null;
  querySelector(selector: string): El | null;
  querySelectorAll(selector: string): ArrayLike<El>;
  getBoundingClientRect(): { left: number; top: number };
  removeAttribute(name: string): void;
  setAttribute(name: string, value: string): void;
  addEventListener(type: string, listener: (event: Ev) => void): void;
  dispatchEvent(event: unknown): boolean;
  remove(): void;
}
interface Ev { target: unknown; key?: string; preventDefault(): void; stopPropagation(): void }
interface Dom {
  document: {
    body: El;
    createElement(tag: string): El;
    querySelector(selector: string): El | null;
    addEventListener(type: string, listener: (event: Ev) => void, capture?: boolean): void;
    removeEventListener(type: string, listener: (event: Ev) => void, capture?: boolean): void;
  };
  KeyboardEvent: new (type: string, init: object) => unknown;
  getComputedStyle(node: El): { backgroundColor: string; color: string; borderColor: string; fontFamily: string };
  innerWidth: number;
  innerHeight: number;
}

const TAB = "workspace-tab-agent_";
const MENU = "workspace-tab-context-";
const TAG_ICON =
  '<path d="M12.586 2.586A2 2 0 0 0 11.172 2H4a2 2 0 0 0-2 2v7.172a2 2 0 0 0 .586 1.414l8.704 8.704a2.426 2.426 0 0 0 3.42 0l6.58-6.58a2.426 2.426 0 0 0 0-3.42z"/><circle cx="7.5" cy="7.5" r=".5" fill="currentColor"/>';

export function registerTabMenu(client: PluginClientContext): () => void {
  if (Platform.OS !== "web") return () => {};
  const dom = globalThis as unknown as Dom;
  const { document } = dom;
  let closePopup = () => {};

  const openPopup = (agentId: string, menu: El) => {
    closePopup();
    const { left, top } = menu.getBoundingClientRect();
    // 지금 테마에 맞도록 메뉴의 색을 그대로 쓴다.
    const label = menu.querySelector('[data-testid$="-rename"] [dir="auto"]') ?? menu;
    const { backgroundColor, borderColor } = dom.getComputedStyle(menu);
    const { color, fontFamily } = dom.getComputedStyle(label);
    const box = document.createElement("div");
    box.setAttribute("role", "dialog");
    box.setAttribute("aria-label", "제목 추천");
    box.style.cssText = `position:fixed;z-index:9999;left:${Math.max(8, Math.min(left, dom.innerWidth - 328))}px;top:${top}px;width:320px;box-sizing:border-box;padding:12px;display:flex;flex-direction:column;gap:8px;border:1px solid ${borderColor};border-radius:8px;background:${backgroundColor};color:${color};font:13px ${fontFamily};box-shadow:0 4px 16px rgba(0,0,0,.2)`;
    document.body.append(box);

    let open = true;
    const onDown = (event: Ev) => {
      if (!box.contains(event.target)) closePopup();
    };
    const onKey = (event: Ev) => {
      if (event.key === "Escape") closePopup();
    };
    document.addEventListener("mousedown", onDown, true);
    document.addEventListener("keydown", onKey, true);
    closePopup = () => {
      open = false;
      document.removeEventListener("mousedown", onDown, true);
      document.removeEventListener("keydown", onKey, true);
      box.remove();
      closePopup = () => {};
    };

    const line = (text: string, css = "") => {
      const node = document.createElement("div");
      node.textContent = text;
      node.style.cssText = css;
      return node;
    };
    const button = (text: string, css: string, run: () => void) => {
      const node = document.createElement("button");
      node.setAttribute("type", "button");
      node.textContent = text;
      node.style.cssText = `font:inherit;color:inherit;background:transparent;border:1px solid ${borderColor};border-radius:6px;padding:7px 10px;cursor:pointer;${css}`;
      node.addEventListener("mouseenter", () => { node.style.background = "rgba(127,127,127,.15)"; });
      node.addEventListener("mouseleave", () => { node.style.background = "transparent"; });
      node.addEventListener("click", run);
      return node;
    };
    const footer = () => {
      const row = line("", "display:flex;justify-content:flex-end;gap:8px");
      row.append(button("다시", "", () => void suggest()), button("그대로 두기", "", () => closePopup()));
      return row;
    };
    const fail = (what: string, error: unknown) => {
      if (open) box.replaceChildren(line(`${what}: ${error instanceof Error ? error.message : String(error)}`), footer());
    };
    const rename = async (title: string) => {
      box.replaceChildren(line("제목 바꾸는 중…"));
      try {
        await client.rpc(titlesRename, { agentId, title });
        if (open) closePopup();
      } catch (error) {
        fail("제목을 바꾸지 못했습니다", error);
      }
    };
    const suggest = async () => {
      box.replaceChildren(line("제목 만드는 중…"));
      try {
        const { titles } = await client.rpc(titlesSuggest, { agentId });
        if (!open) return;
        box.replaceChildren(
          line("이 제목으로 바꿀까요?", "font-weight:600"),
          ...titles.map((title) => button(title, "text-align:left", () => void rename(title))),
          footer(),
        );
      } catch (error) {
        fail("제목을 만들지 못했습니다", error);
      }
    };
    void suggest();
  };

  /** 메뉴가 떠 있으면 「이름 변경」 아래에 항목을 넣는다. 메뉴 모양이 바뀌어 못 찾으면 넣지 않는다. */
  const inject = (agentId: string): boolean => {
    const menu = document.querySelector(`[data-menu-surface][data-testid^="${MENU}"]`);
    if (!menu) return false;
    const rename = menu.querySelector(`[data-testid^="${MENU}"][data-testid$="-rename"]`);
    if (!rename || menu.querySelector("[data-control-center]")) return true;
    const item = rename.cloneNode(true);
    const text = item.querySelector('[dir="auto"]');
    const icon = item.querySelector("svg");
    if (!text) return true;
    text.textContent = "제목 추천";
    if (icon) icon.innerHTML = TAG_ICON;
    item.removeAttribute("data-testid");
    item.removeAttribute("data-menu-item");
    item.setAttribute("data-control-center", "titles");
    item.addEventListener("mouseenter", () => { item.style.background = "rgba(127,127,127,.12)"; });
    item.addEventListener("mouseleave", () => { item.style.background = ""; });
    item.addEventListener("click", (event) => {
      event.stopPropagation();
      openPopup(agentId, menu);
      menu.dispatchEvent(new dom.KeyboardEvent("keydown", { key: "Escape", code: "Escape", bubbles: true, cancelable: true }));
    });
    rename.after(item);
    return true;
  };

  let timer: ReturnType<typeof setTimeout> | undefined;
  const onContextMenu = (event: Ev) => {
    clearTimeout(timer);
    // 세션 ID 는 탭에서 읽는다. 앱 안에서 시작한 세션은 메뉴의 testid 에 세션 ID 가 없다(tab_…).
    const tab = (event.target as El).closest(`[data-testid^="${TAB}"]`);
    if (!tab) return;
    const agentId = tab.dataset.testid!.slice(TAB.length);
    // 메뉴는 우클릭 뒤에 그려진다. 그려질 때까지 1초만 기다린다.
    const until = Date.now() + 1000;
    const look = () => {
      if (!inject(agentId) && Date.now() < until) timer = setTimeout(look, 30);
    };
    timer = setTimeout(look, 0);
  };
  document.addEventListener("contextmenu", onContextMenu, true);
  return () => {
    clearTimeout(timer);
    document.removeEventListener("contextmenu", onContextMenu, true);
    closePopup();
  };
}
