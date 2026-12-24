import assert from "node:assert/strict";
import { test } from "node:test";
import { renameArgs } from "../server/titles";
import { parseTitles, sampleTurns, titleContext, titlesRename } from "../shared/titles";

const user = (text: string) => ({ item: { type: "user_message", text } });
const reply = (text: string) => ({ item: { type: "assistant_message", text } });

test("제목 후보: 겹치거나 빈 것은 빼고 세 개까지, 형식이 틀리면 거절한다", () => {
  assert.deepEqual(parseTitles('{"titles":["메모 앱\\n설계"," 메모 앱 설계 ","","나","다","라"]}'), ["메모 앱 설계", "나", "다"]);
  assert.equal(parseTitles(`{"titles":["${"가".repeat(80)}"]}`)[0]!.length, 40);
  assert.throws(() => parseTitles('{"titles":[]}'));
  assert.throws(() => parseTitles('{"other":1}'));
});

test("제목용 대화: 짧은 답에도 앞뒤 답변이 붙고, 도구 기록은 빠진다", () => {
  const text = titleContext("공부하자", [user("DAG 가 뭐야"), reply("중간"), { item: { type: "tool_call", text: "ls" } }, reply("순서도. 더 볼까?"), user("응"), user(""), reply("끝")]);
  assert.match(text, /<user>DAG 가 뭐야<\/user>\n<assistant>순서도. 더 볼까\?<\/assistant>/);
  assert.match(text, /<user>응<\/user>\n<assistant><\/assistant>/);
  assert.match(text, /<user><\/user>\n<assistant>끝</);
  assert.doesNotMatch(text, /ls|중간/);
});

test("제목용 대화: 도구 실행에서 멈춘 답변은 넣지 않는다", () => {
  const stopped = [reply("딴 얘기부터 찾음"), { item: { type: "tool_call" } }];
  const text = titleContext("", [user("DAG"), reply("순서도"), user(""), ...stopped, user("다시"), ...stopped]);
  assert.doesNotMatch(text, /딴 얘기/);
  assert.equal(text.match(/<turn>/g)!.length, 2);
});

test("제목용 대화: 긴 대화는 처음과 최근을 지키고 사이는 고르게 뽑는다", () => {
  const picked = sampleTurns(Array.from({ length: 100 }, (_, i) => i));
  assert.deepEqual(picked, [0, 9, 19, 28, 38, 48, 57, 67, 76, 86, 96, 97, 98, 99]);
  assert.deepEqual(sampleTurns([1, 2, 3]), [1, 2, 3]);
});

test("이름 바꾸기: 옵션처럼 보이는 제목도 값으로만 넘기고, 이상한 ID 는 거절한다", () => {
  assert.deepEqual(renameArgs("a-1", "--host x; rm", "/h"), ["agent", "update", "a-1", "--name=--host x; rm", "--home=/h"]);
  const ok = (agentId: string, title: string) => titlesRename.input.safeParse({ agentId, title }).success;
  assert.deepEqual([ok("a-1", "제목"), ok("--host", "제목"), ok("a 1", "제목"), ok("a-1", "줄\n바꿈"), ok("a-1", " ")], [true, false, false, false, false]);
});
