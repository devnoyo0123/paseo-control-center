import type { PaseoApi } from "@getpaseo/client";
import { type Session, toSession } from "../shared/fleet";

/** 보관·백그라운드 세션은 뺀다. Operator 자신도 백그라운드라 여기 나오지 않는다. */
export async function listSessions(paseo: PaseoApi): Promise<Session[]> {
  const sessions: Session[] = [];
  let cursor: string | undefined;
  do {
    const page = await paseo.agents.list({
      filter: { includeArchived: false, includeBackground: false },
      page: { limit: 200, ...(cursor ? { cursor } : {}) },
    });
    sessions.push(...page.entries.map(toSession));
    cursor = page.pageInfo.hasMore ? (page.pageInfo.nextCursor ?? undefined) : undefined;
  } while (cursor);
  return sessions;
}
