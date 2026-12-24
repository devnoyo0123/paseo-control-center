import { usePaseo } from "@getpaseo/plugin/client";
import { useEffect, useMemo, useState } from "react";
import { type AgentEntry, buildTrees, type Session, toSession, type Tree } from "../shared/fleet";

export interface Fleet {
  status: "loading" | "live" | "error";
  error: string | null;
  sessions: Session[];
  trees: Tree[];
}

const RETRY_MS = 5_000;

/** 선택한 호스트의 세션 목록을 구독한다. 백그라운드·보관 세션은 켰을 때만 들어온다. */
export function useFleet({ archived = false, background = false } = {}): Fleet {
  const paseo = usePaseo();
  const [state, setState] = useState<{
    status: Fleet["status"];
    error: string | null;
    byId: ReadonlyMap<string, Session>;
  }>({ status: "loading", error: null, byId: new Map() });

  useEffect(() => {
    let live = true;
    let release: (() => Promise<void>) | null = null;
    let retry: ReturnType<typeof setTimeout> | null = null;
    const filter = { includeArchived: archived, includeBackground: background };

    const merge = (entries: readonly AgentEntry[], reset: boolean) => {
      if (!live) return;
      setState((previous) => {
        const byId = new Map(reset ? [] : previous.byId);
        for (const entry of entries) byId.set(entry.agent.id, toSession(entry));
        return { status: "live", error: null, byId };
      });
    };
    const fail = (error: unknown) => {
      if (!live || retry) return;
      setState((previous) => ({
        ...previous,
        status: "error",
        error: error instanceof Error ? error.message : String(error),
      }));
      retry = setTimeout(() => {
        retry = null;
        void start();
      }, RETRY_MS);
    };
    const start = async () => {
      try {
        const { subscription } = await paseo.agents.list({ filter, page: { limit: 200 }, subscribe: {} });
        if (!live) return void subscription.release();
        release = () => subscription.release();
        subscription.subscribe({
          snapshot: ({ entries, pageInfo }) => {
            merge(entries, true);
            void loadRest(pageInfo.hasMore ? pageInfo.nextCursor : null).catch(fail);
          },
          update: (message) => {
            if (!live || message.type !== "agent_update") return;
            const update = message.payload;
            if (update.kind !== "remove") return merge([update], false);
            setState((previous) => {
              const byId = new Map(previous.byId);
              byId.delete(update.agentId);
              return { ...previous, byId };
            });
          },
          error: fail,
        });
      } catch (error) {
        fail(error);
      }
    };
    const loadRest = async (first: string | null) => {
      let cursor = first;
      while (cursor && live) {
        const page = await paseo.agents.list({ filter, page: { limit: 200, cursor } });
        merge(page.entries, false);
        cursor = page.pageInfo.hasMore ? page.pageInfo.nextCursor : null;
      }
    };
    setState({ status: "loading", error: null, byId: new Map() });
    void start();
    return () => {
      live = false;
      if (retry) clearTimeout(retry);
      void release?.();
    };
  }, [paseo, archived, background]);

  return useMemo(() => {
    const sessions = [...state.byId.values()].sort((a, b) => b.lastActivityAt.localeCompare(a.lastActivityAt));
    return { status: state.status, error: state.error, sessions, trees: buildTrees(sessions) };
  }, [state]);
}
