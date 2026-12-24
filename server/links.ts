import type { PaseoApi } from "@getpaseo/client";
import type { SessionLink } from "../shared/contracts";
import { listSessions } from "./fleet";

/** 가장 최근에 짚은 세션만 메모리에 둔다. 다시 짚으면 통째로 바뀐다. */
export class Links {
  private items: SessionLink[] = [];

  list(): SessionLink[] {
    return this.items.map((item) => ({ ...item }));
  }

  clear(): void {
    this.items = [];
  }

  async show(paseo: PaseoApi, input: readonly { agentId: string; note: string }[]): Promise<number> {
    const sessions = new Map((await listSessions(paseo)).map((session) => [session.id, session]));
    const next = new Map<string, SessionLink>();
    for (const { agentId, note } of input) {
      const target = sessions.get(agentId);
      if (!target) throw new Error(`그 id 의 세션이 없습니다: ${agentId}. cc_list_sessions 로 id 를 확인하세요.`);
      next.set(agentId, { agentId, agentTitle: target.title, workspaceName: target.workspaceName, note });
    }
    this.items = [...next.values()];
    return this.items.length;
  }
}
