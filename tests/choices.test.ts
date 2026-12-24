import assert from "node:assert/strict";
import { test } from "node:test";
import { ChoiceMaker } from "../server/choices";
import type { PaseoApi } from "../server/paseo";
import { type Choices, lastExchange, parseChoices, resolveThinking, withReply } from "../shared/choices";

const option = (label: string, recommended = false) => ({ label, pro: "", con: "", reply: label, recommended });
const say = (seqEnd: number, type: string, text?: string) => ({ seqEnd, item: { type, text } });

test("선택지: 추천은 하나만 남기고, 형식이 틀리면 거절한다", () => {
  const raw = JSON.stringify({ decision: "d", options: [option("a"), option("b", true), option("c", true)] });
  assert.deepEqual(parseChoices(`\`\`\`json\n${raw}\n\`\`\``).options.map((o) => o.recommended), [false, true, false]);
  assert.equal(parseChoices(`설명\n\`\`\`json\n${raw}\n\`\`\`\n\n뒤에 붙인 글 {참고}`).options.length, 3);
  assert.throws(() => parseChoices("그냥 글"));
  assert.throws(() => parseChoices('{"decision":"d"}'));
});

test("마지막 대화: 답변이 없으면 없음, 길면 끝부분을 남긴다", () => {
  assert.equal(lastExchange([say(1, "user_message", "질문")]), null);
  const long = lastExchange([say(1, "user_message", "질문"), say(2, "tool_call"), say(3, "assistant_message", `${"가".repeat(9000)}끝?`)])!;
  assert.deepEqual([long.key, long.user, long.reply.endsWith("끝?"), long.reply.length], [3, "질문", true, 8001]);
});

test("effort: 모델이 지원하지 않으면 기본값으로 바꾼다", () => {
  const model = { thinkingOptions: [{ id: "low" }, { id: "high" }], defaultThinkingOptionId: "high" };
  assert.equal(resolveThinking(model, "low"), "low");
  assert.equal(resolveThinking(model, "off"), "high");
  assert.equal(resolveThinking({}, "low"), undefined);
});

test("같은 답변은 한 번만 만들고, 새 답변·다시·실패는 새로 만든다", async () => {
  let seq = 3;
  let calls = 0;
  let fail = false;
  const paseo = {
    agents: { ref: () => ({ timeline: { refetch: async () => ({ epoch: "e", entries: [say(1, "user_message", "q"), say(seq, "assistant_message", "a")] }) } }) },
  } as unknown as PaseoApi;
  const result: Choices = { decision: "d", options: [] };
  const maker = new ChoiceMaker(async () => ({ model: "m", thinking: "low" }), async () => {
    calls += 1;
    if (fail) throw new Error("실패");
    return result;
  });
  assert.deepEqual(await maker.get(paseo, "a", "peek"), { available: true, choices: null });
  await Promise.all([maker.get(paseo, "a", "create"), maker.get(paseo, "a", "create")]);
  assert.deepEqual((await maker.get(paseo, "a", "peek")).choices, result);
  assert.equal(calls, 1);
  await maker.get(paseo, "a", "again");
  assert.equal(calls, 2);
  seq = 5;
  assert.equal((await maker.get(paseo, "a", "peek")).choices, null);
  fail = true;
  await assert.rejects(maker.get(paseo, "a", "create"));
  fail = false;
  await maker.get(paseo, "a", "create");
  assert.equal(calls, 4);
});

test("답장: 쓰던 글은 두고, 전에 넣은 답장만 바꿔 끼운다", () => {
  assert.equal(withReply("", "가"), "가");
  assert.equal(withReply("쓰던 글", "가"), "쓰던 글\n가");
  assert.equal(withReply("쓰던 글\n가", "나", "가"), "쓰던 글\n나");
  assert.equal(withReply("가", "나", "가"), "나");
  assert.equal(withReply("가 고침", "나", "가"), "가 고침\n나");
});
