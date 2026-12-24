import type { PluginClientContext, PluginComposer } from "@getpaseo/plugin/client";
import { toQuote } from "../shared/quote";
import { chatInputFocuser, selectedChatText, watchChatSelection } from "./web";

/** Operator 화면은 워크스페이스 탭이 아니라서 「포커스된 채팅」으로 잡히지 않는다. 열려 있는 동안 직접 알려 준다. */
let screenAgentId: string | null = null;
export function setScreenAgent(agentId: string | null): void {
  screenAgentId = agentId;
}

export const isScreenAgent = (agentId: string): boolean => screenAgentId === agentId;

/** 채팅에서 드래그한 글을 그 채팅의 입력창에 인용으로 넣는다. 버튼과 단축키가 같이 쓴다. */
export function registerQuote(client: PluginClientContext): () => void {
  const tabComposer = (): PluginComposer | undefined => client.composers({ focused: true })[0];
  const screenComposer = (): PluginComposer | undefined =>
    screenAgentId ? client.composers({ agentId: screenAgentId })[0] : undefined;
  const add = async () => {
    const text = selectedChatText();
    const tab = tabComposer();
    const target = tab ?? screenComposer();
    if (!text || !target) return;
    // composer.focus() 는 그 세션의 워크스페이스 탭을 연다. Operator 화면에서는 화면이 바뀌므로 입력창에 직접 커서를 둔다.
    const focusHere = tab ? null : chatInputFocuser();
    target.insertText(toQuote(text, target.prompt));
    if (focusHere) focusHere();
    else await target.focus();
  };
  client.addAction({
    id: "quote",
    title: "선택한 글을 채팅에 추가",
    icon: "MessageSquareQuote",
    context: "global",
    run: add,
  });
  client.addKeybinding({ action: "quote", combo: "Mod+Shift+K" });
  return watchChatSelection({
    label: "채팅에 추가",
    enabled: () => (tabComposer() ?? screenComposer()) !== undefined,
    onPress: () => void add().catch((error) => console.error("채팅에 추가하지 못했습니다:", error)),
  });
}
