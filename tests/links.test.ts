import assert from "node:assert/strict";
import { test } from "node:test";
import type { PaseoApi } from "@getpaseo/client";
import { Links } from "../server/links";

const entry = (id: string, title: string) => ({
  agent: { id, provider: "claude", cwd: "/tmp/w", title, status: "idle", createdAt: "2026-01-01T00:00:00Z", updatedAt: "2026-01-01T00:00:00Z" },
});
const paseo = {
  agents: { list: async () => ({ entries: [entry("a", "작업 A"), entry("b", "작업 B")], pageInfo: { hasMore: false } }) },
} as unknown as PaseoApi;

test("짚은 세션은 제목과 함께 남고, 다시 짚으면 바뀐다", async () => {
  const links = new Links();
  await links.show(paseo, [{ agentId: "a", note: "첫 메모" }, { agentId: "a", note: "둘째 메모" }]);
  assert.deepEqual(links.list(), [{ agentId: "a", agentTitle: "작업 A", workspaceName: "w", note: "둘째 메모" }]);
  await links.show(paseo, [{ agentId: "b", note: "셋째 메모" }]);
  assert.deepEqual(links.list().map((l) => l.agentId), ["b"]);
  links.clear();
  assert.deepEqual(links.list(), []);
});

test("없는 세션이 섞이면 거절하고 이전 카드를 둔다", async () => {
  const links = new Links();
  await links.show(paseo, [{ agentId: "a", note: "작업 A" }]);
  await assert.rejects(links.show(paseo, [{ agentId: "b", note: "" }, { agentId: "없음", note: "" }]));
  assert.deepEqual(links.list().map((l) => l.agentId), ["a"]);
});
