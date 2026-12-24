import { defineRpc, defineSettings } from "@getpaseo/plugin";
import { z } from "zod";
import { clip, lastReply } from "./fleet";

export const CHOICES_ROLE = "choices";

export const ChoicesSchema = z.object({
  decision: z.string(),
  options: z
    .array(z.object({ label: z.string(), pro: z.string(), con: z.string(), reply: z.string(), recommended: z.boolean() }))
    .max(4),
});
export type Choices = z.infer<typeof ChoicesSchema>;

/** 모델이 JSON 앞뒤에 설명을 붙여도 JSON 부분만 읽는다. */
function findJson(raw: string): unknown {
  const start = raw.indexOf("{");
  for (let end = raw.lastIndexOf("}"); start >= 0 && end > start; end = raw.lastIndexOf("}", end - 1)) {
    try {
      return JSON.parse(raw.slice(start, end + 1));
    } catch {
      // 뒤에 붙은 글의 괄호일 수 있어 앞쪽 괄호로 다시 본다.
    }
  }
  throw new Error("모델의 답을 선택지로 읽지 못했습니다");
}

/** 추천은 하나까지만 남긴다. */
export function parseChoices(raw: string): Choices {
  const result = ChoicesSchema.safeParse(findJson(raw));
  if (!result.success) throw new Error("모델의 답이 선택지 형식과 다릅니다");
  const parsed = result.data;
  const first = parsed.options.findIndex((option) => option.recommended);
  return { ...parsed, options: parsed.options.map((option, i) => ({ ...option, recommended: i === first })) };
}

interface Entry {
  seqEnd: number;
  item: { type: string; text?: string };
}

/** 마지막 답변과 그 턴의 사용자 메시지. 답변이 없으면 null. key 가 같으면 같은 답변이다. */
export function lastExchange(entries: readonly Entry[]): { key: number; user: string; reply: string } | null {
  const reply = lastReply(entries.map((entry) => entry.item));
  if (!reply) return null;
  const last = entries.filter((entry) => entry.item.type === "assistant_message").at(-1)!;
  const user = entries.filter((entry) => entry.item.type === "user_message").at(-1)?.item.text ?? "";
  // 결정할 내용은 답변 끝에 있을 때가 많아서, 길면 앞을 자른다.
  return { key: last.seqEnd, user: clip(user, 1500), reply: reply.length > 8000 ? `…${reply.slice(-8000)}` : reply };
}

/** 쓰던 글은 두고 답장을 아래에 붙인다. 바로 전에 넣은 답장이 끝에 그대로 있으면 바꿔 끼운다. */
export function withReply(prompt: string, reply: string, previous?: string): string {
  let kept = prompt.trimEnd();
  if (previous && (kept === previous || kept.endsWith(`\n${previous}`))) kept = kept.slice(0, -previous.length).trimEnd();
  return kept ? `${kept}\n${reply}` : reply;
}

/** 고른 모델이 그 effort 를 지원하지 않으면 모델 기본값을 쓴다. */
export function resolveThinking(
  model: { thinkingOptions?: { id: string }[]; defaultThinkingOptionId?: string } | undefined,
  wanted: string,
): string | undefined {
  if (!model) return wanted;
  if (model.thinkingOptions?.some((option) => option.id === wanted)) return wanted;
  return model.defaultThinkingOptionId ?? model.thinkingOptions?.[0]?.id;
}

/** mode: peek 은 만들어 둔 것만 읽는다. create 는 없으면 만들고, again 은 새로 만든다. */
export const choicesGet = defineRpc({
  name: "choices.get",
  input: z.object({ agentId: z.string().min(1), mode: z.enum(["peek", "create", "again"]) }),
  output: z.object({ available: z.boolean(), choices: ChoicesSchema.nullable() }),
});

export const choicePreferences = defineSettings({
  id: "choices",
  scope: "host",
  version: 1,
  schema: z.object({
    model: z.string().min(1).default("claude-sonnet-5-6"),
    thinking: z.string().min(1).default("low"),
    auto: z.boolean().default(false),
  }),
});
