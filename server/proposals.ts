import { randomUUID } from "node:crypto";
import type { PaseoApi } from "@getpaseo/client";
import type { Proposal } from "../shared/contracts";
import { listSessions } from "./fleet";

const TTL_MS = 60 * 60 * 1000;
const MAX_PENDING = 10;
const KEEP = 30;

/**
 * Operator 는 제안만 남기고, 전송은 사용자가 카드에서 누른 decide() 만 한다.
 * 메모리에만 둔다: 플러그인을 다시 불러오면 대기 중이던 제안은 사라지고, 전송되지 않는다.
 */
export class Proposals {
  private items: Proposal[] = [];

  constructor(private readonly now: () => number = Date.now) {}

  list(): Proposal[] {
    for (const item of this.items) {
      if (item.status === "pending" && this.now() - Date.parse(item.createdAt) > TTL_MS) {
        item.status = "expired";
        item.note = "1시간이 지나 만료됐습니다";
      }
    }
    return this.items.map((item) => ({ ...item }));
  }

  async add(paseo: PaseoApi, input: { agentId: string; prompt: string; reason: string }): Promise<Proposal> {
    if (this.list().filter((item) => item.status === "pending").length >= MAX_PENDING) {
      throw new Error("승인 대기 중인 제안이 너무 많습니다. 사용자가 먼저 처리해야 합니다.");
    }
    const target = (await listSessions(paseo)).find((session) => session.id === input.agentId);
    if (!target) throw new Error("그 id 의 세션이 없습니다. list_sessions 로 id 를 확인하세요.");
    const item: Proposal = {
      id: randomUUID(),
      agentId: target.id,
      agentTitle: target.title,
      workspaceName: target.workspaceName,
      prompt: input.prompt,
      reason: input.reason,
      status: "pending",
      note: null,
      createdAt: new Date(this.now()).toISOString(),
    };
    this.items = [item, ...this.items].slice(0, KEEP);
    return { ...item };
  }

  /** 같은 카드는 한 번만 처리한다. 상태를 먼저 바꾼 뒤 전송하므로 두 번 눌러도 한 번만 나간다. */
  async decide(paseo: PaseoApi, id: string, approve: boolean): Promise<void> {
    this.list();
    const item = this.items.find((candidate) => candidate.id === id);
    if (!item) throw new Error("제안을 찾을 수 없습니다. 플러그인이 다시 불러와졌을 수 있습니다.");
    if (item.status !== "pending") return;
    if (!approve) {
      item.status = "rejected";
      return;
    }
    item.status = "sending";
    try {
      if (!(await listSessions(paseo)).some((session) => session.id === item.agentId)) {
        throw new Error("대상 세션이 보관됐거나 없어졌습니다");
      }
      await paseo.agents.ref(item.agentId).send(item.prompt, { activeTurnBehavior: "queue" });
      item.status = "sent";
    } catch (error) {
      item.status = "failed";
      item.note = error instanceof Error ? error.message : String(error);
    }
  }
}
