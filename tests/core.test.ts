import assert from "node:assert/strict";
import { test } from "node:test";
import { layoutMap, NODE_H, NODE_W } from "../client/map-layout";
import { Proposals } from "../server/proposals";
import { alertKey, Watcher } from "../server/watcher";
import { ACK_KEY, type AgentEntry, buildTrees, flatten, lastReply, PARENT_LABEL, toSession, treeBucket } from "../shared/fleet";

type Agent = AgentEntry["agent"];
const entry = (id: string, over: Partial<Agent> = {}, parent?: string): AgentEntry => ({
  agent: {
    id, workspaceId: "w1", provider: "claude", cwd: "/tmp/x", title: id, status: "idle",
    createdAt: "2026-01-01T00:00:00Z", updatedAt: "2026-01-01T00:00:00Z",
    labels: parent ? { [PARENT_LABEL]: parent } : {}, ...over,
  },
});
const permission = [{ id: "p1", kind: "tool", name: "Bash", input: { command: "rm x" } }];

test("상태 판정", () => {
  assert.equal(toSession(entry("a")).bucket, "idle");
  assert.equal(toSession(entry("a", { status: "running" })).bucket, "running");
  assert.equal(toSession(entry("a", { status: "running", pendingPermissions: permission })).bucket, "need");
  assert.equal(toSession(entry("a", { status: "error" })).bucket, "need");
  assert.equal(toSession(entry("a", { attentionReason: "finished" })).bucket, "review");
  assert.equal(toSession(entry("a", { attentionReason: "finished", backgroundWork: { count: 1 } })).bucket, "running");
  assert.equal(toSession(entry("a", { status: "error", archivedAt: "2026-01-01T00:00:00Z" })).bucket, "idle");
});

test("확인함은 그 일에만 적용되고, 새 턴이 끝나면 다시 뜬다", () => {
  const first = { attentionReason: "finished" as const, attentionTimestamp: "2026-01-01T01:00:00Z" };
  const ack = { [ACK_KEY]: toSession(entry("a", first)).signature };
  assert.equal(toSession(entry("a", { ...first, metadata: ack })).bucket, "idle");
  assert.equal(toSession(entry("a", { ...first, attentionTimestamp: "2026-01-01T02:00:00Z", metadata: ack })).bucket, "review");
});

test("트리: 하위 막힘은 올라오고, 고아·순환도 한 번씩만 나온다", () => {
  const [tree] = buildTrees([entry("r"), entry("c", { pendingPermissions: permission }, "r")].map(toSession));
  assert.equal(treeBucket(tree!), "need");
  const odd = buildTrees([entry("o", {}, "gone"), entry("x", {}, "y"), entry("y", {}, "x")].map(toSession));
  assert.deepEqual(odd.flatMap(flatten).map((s) => s.id).sort(), ["o", "x", "y"]);
});

test("마지막 응답은 조각을 잇고 이전 턴은 섞지 않는다", () => {
  assert.equal(lastReply([
    { type: "assistant_message", text: "옛" }, { type: "tool_call" },
    { type: "assistant_message", text: "안" }, { type: "assistant_message", text: "녕" }, { type: "todo" },
  ]), "안녕");
});

test("지도: 노드가 겹치지 않고 상자 안에 있다", () => {
  const list = [entry("r"), ...["a", "b", "c"].map((id) => entry(id, {}, "r")), entry("a1", {}, "a"), entry("a2", {}, "a"),
    entry("solo"), entry("other", { workspaceId: "w2" })];
  const { groups } = layoutMap(buildTrees(list.map(toSession)), 900);
  assert.equal(groups.flatMap((g) => g.nodes).length, list.length);
  for (const g of groups) {
    g.nodes.forEach((n, i) => {
      assert.ok(n.x >= 0 && n.y >= 0 && n.x + NODE_W <= g.w && n.y + NODE_H <= g.h);
      for (const m of g.nodes.slice(i + 1)) assert.ok(Math.abs(n.x - m.x) >= NODE_W || Math.abs(n.y - m.y) >= NODE_H);
    });
  }
});

const fakePaseo = (entries: AgentEntry[], sent: string[]) => ({
  agents: {
    list: async () => ({ entries, pageInfo: { hasMore: false, nextCursor: null } }),
    ref: (id: string) => ({ send: async (text: string) => void sent.push(`${id}:${text}`) }),
  },
}) as never;

test("제안은 승인 전에는 안 나가고, 두 번 눌러도 한 번만 나간다", async () => {
  const sent: string[] = [];
  const paseo = fakePaseo([entry("a")], sent);
  const proposals = new Proposals();
  const { id } = await proposals.add(paseo, { agentId: "a", prompt: "hi", reason: "" });
  assert.deepEqual(sent, []);
  await Promise.all([proposals.decide(paseo, id, true), proposals.decide(paseo, id, true)]);
  assert.deepEqual(sent, ["a:hi"]);
  await assert.rejects(proposals.add(paseo, { agentId: "none", prompt: "hi", reason: "" }));
});

test("거절·만료·사라진 대상은 전송되지 않는다", async () => {
  const sent: string[] = [];
  const entries = [entry("a")];
  const paseo = fakePaseo(entries, sent);
  let now = Date.now();
  const proposals = new Proposals(() => now);
  const add = () => proposals.add(paseo, { agentId: "a", prompt: "hi", reason: "" });
  const [no, gone, old] = [await add(), await add(), await add()];
  await proposals.decide(paseo, no.id, false);
  await proposals.decide(paseo, no.id, true);
  entries.length = 0;
  await proposals.decide(paseo, gone.id, true);
  now += 2 * 60 * 60 * 1000;
  await proposals.decide(paseo, old.id, true);
  assert.deepEqual(sent, []);
  assert.deepEqual(proposals.list().map((p) => p.status), ["expired", "failed", "rejected"]);
});

test("감시: 처음부터 막힌 것과 20초 안에 풀린 것은 빼고 한 번만 보고한다", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  let observer: any;
  const reports: string[][] = [];
  const watcher = new Watcher(async (_paseo, sessions) => void reports.push(sessions.map((s) => s.id)));
  watcher.attach({ agents: { list: async () => ({ subscription: { subscribe: (o: unknown) => { observer = o; }, release: async () => {} } }) } } as never);
  await new Promise((r) => setImmediate(r));
  const update = (e: AgentEntry) => observer.update({ type: "agent_update", payload: { kind: "upsert", ...e } });
  observer.snapshot({ entries: [entry("old", { status: "error" }), entry("a"), entry("b")] });
  update(entry("a", { status: "error" }));
  update(entry("a", { status: "error" }));
  update(entry("b", { pendingPermissions: permission }));
  update(entry("b"));
  t.mock.timers.tick(20_000);
  await new Promise((r) => setImmediate(r));
  assert.deepEqual(reports, [["a"]]);
  assert.equal(alertKey(toSession(entry("a", { status: "running" }))), null);
  await watcher.stop();
});
