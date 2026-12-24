import assert from "node:assert/strict";
import { test } from "node:test";
import { toQuote } from "../shared/quote";

test("인용: 줄마다 > 를 붙이고, 쓰던 글이 있으면 띄운다", () => {
  assert.equal(toQuote("가\n\n\n\n나 \n", ""), "> 가\n>\n> 나\n\n");
  assert.equal(toQuote("가", "쓰던 글"), "\n\n> 가\n\n");
  assert.equal(toQuote("가", "쓰던 글\n"), "> 가\n\n");
});
