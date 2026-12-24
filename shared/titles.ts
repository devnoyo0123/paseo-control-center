import { defineRpc, defineSettings } from "@getpaseo/plugin";
import { z } from "zod";
import { findJson } from "./choices";
import { clip, lastReply } from "./fleet";

export const TITLES_ROLE = "titles";
export const TITLE_MAX = 40;

interface Entry {
  item: { type: string; text?: string };
}

const flat = (text: string) => text.replace(/\s+/g, " ").trim();

/** 줄바꿈과 겹치는 후보를 없애고 세 개까지만 남긴다. */
export function parseTitles(raw: string): string[] {
  const result = z.object({ titles: z.array(z.string()) }).safeParse(findJson(raw));
  const titles = result.success ? [...new Set(result.data.titles.map((title) => clip(flat(title), TITLE_MAX)).filter(Boolean))] : [];
  if (titles.length === 0) throw new Error("모델의 답을 제목으로 읽지 못했습니다");
  return titles.slice(0, 3);
}

interface Turn { user: string; reply: string }

/**
 * 내 메시지 하나와 그 뒤의 마지막 답변을 한 차례로 묶는다. 도구 실행 기록은 버린다.
 * 도구 실행으로 끝난 차례는 하다 만 것이라 답변을 비운다. 글도 답변도 없는 차례는 뺀다.
 */
function toTurns(entries: readonly Entry[]): Turn[] {
  const groups: { user: string; items: Entry["item"][] }[] = [];
  for (const { item } of entries) {
    if (item.type === "user_message") groups.push({ user: flat(item.text ?? ""), items: [] });
    else groups.at(-1)?.items.push(item);
  }
  return groups
    .map(({ user, items }) => {
      const last = items.findLast(({ type }) => type === "assistant_message" || type === "tool_call");
      return { user, reply: last?.type === "assistant_message" ? flat(lastReply(items)) : "" };
    })
    .filter(({ user, reply }) => user || reply);
}

/** 첫 차례와 최근 네 차례는 꼭 넣고, 나머지는 그 사이에서 고르게 뽑는다. */
export function sampleTurns<T>(turns: readonly T[], max = 14, recent = 4): T[] {
  if (turns.length <= max) return [...turns];
  const early = turns.length - recent;
  const count = max - recent;
  return [...Array.from({ length: count }, (_, i) => turns[Math.floor((i * early) / count)]!), ...turns.slice(early)];
}

/** 답변의 앞(결론)과 끝(되묻는 말)만 남긴다. */
const ends = (text: string) => (text.length > 500 ? `${text.slice(0, 300)} … ${text.slice(-200)}` : text);

/** 제목을 정할 때 볼 대화. 대화 전체에서 고르게 뽑아 한 차례가 주제를 좌우하지 않게 한다. */
export function titleContext(title: string, entries: readonly Entry[]): string {
  return [
    "<conversation>",
    `<current_title>${clip(title, 200)}</current_title>`,
    ...sampleTurns(toTurns(entries)).map(({ user, reply }) => `<turn>\n<user>${clip(user, 400)}</user>\n<assistant>${ends(reply)}</assistant>\n</turn>`),
    "</conversation>",
  ].join("\n");
}

export const titlesSuggest = defineRpc({
  name: "titles.suggest",
  input: z.object({ agentId: z.string().min(1) }),
  output: z.object({ titles: z.array(z.string()) }),
});

export const titlesRename = defineRpc({
  name: "titles.rename",
  input: z.object({
    // 명령 인자로 넘기므로 세션 ID 모양만 받는다.
    agentId: z.string().regex(/^[A-Za-z0-9][\w-]*$/),
    title: z.string().trim().min(1).max(TITLE_MAX).regex(/^[^\p{Cc}]+$/u),
  }),
  output: z.object({}),
});

export const titlePreferences = defineSettings({
  id: "titles",
  scope: "host",
  version: 1,
  schema: z.object({
    model: z.string().min(1).default("claude-haiku-5-5"),
    thinking: z.string().min(1).default("low"),
  }),
});
