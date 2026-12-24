/** 세션 상태 판정과 트리. Dashboard·Map·Operator 가 같은 숫자를 내도록 여기서만 정한다. */

export const PARENT_LABEL = "paseo.parent-agent-id";
export const ROLE_LABEL = "control-center/role";
export const OPERATOR_ROLE = "operator";
export const ACK_KEY = "control-center.ack";

export type Bucket = "need" | "review" | "running" | "idle";
export const BUCKETS: readonly Bucket[] = ["need", "review", "running", "idle"];
export const BUCKET_LABEL: Record<Bucket, string> = {
  need: "내 반응 필요",
  review: "확인 필요",
  running: "실행 중",
  idle: "대기",
};

export interface PendingRequest {
  id: string;
  kind: string;
  text: string;
}

export interface Session {
  id: string;
  parentId: string | null;
  workspaceId: string;
  workspaceName: string;
  projectName: string;
  branch: string | null;
  title: string;
  provider: string;
  model: string | null;
  status: string;
  background: boolean;
  archived: boolean;
  pending: PendingRequest[];
  error: string | null;
  /** 이 값이 같으면 사용자가 이미 「확인함」을 누른 상태와 같다. */
  signature: string;
  bucket: Bucket;
  lastActivityAt: string;
}

/** SDK 목록 항목 중 여기서 읽는 필드만. */
export interface AgentEntry {
  agent: {
    id: string;
    workspaceId?: string | null;
    provider: string;
    model?: string | null;
    cwd: string;
    title?: string | null;
    status: string;
    labels?: Record<string, string>;
    metadata?: Record<string, unknown>;
    background?: boolean;
    archivedAt?: string | null;
    createdAt: string;
    updatedAt: string;
    lastUserMessageAt?: string | null;
    lastError?: string;
    attentionReason?: "finished" | "error" | "permission" | null;
    attentionTimestamp?: string | null;
    backgroundWork?: { count: number };
    waitingOn?: number;
    pendingPermissions?: readonly {
      id: string;
      kind: string;
      name: string;
      title?: string;
      description?: string;
      input?: unknown;
    }[];
  };
  project?: {
    projectName?: string;
    workspaceName?: string | null;
    checkout?: { currentBranch?: string | null };
  } | null;
}

export function clip(text: string, max: number): string {
  const flat = text.trim();
  return flat.length > max ? `${flat.slice(0, max - 1)}…` : flat;
}

function requestText(request: NonNullable<AgentEntry["agent"]["pendingPermissions"]>[number]): string {
  const input = (request.input ?? {}) as Record<string, unknown>;
  const questions = Array.isArray(input.questions) ? (input.questions as { question?: unknown }[]) : [];
  const question = questions.map((q) => q.question).filter((q) => typeof q === "string").join(" / ");
  const command = typeof input.command === "string" ? input.command : "";
  return clip(question || command || request.title || request.description || request.name, 300);
}

export function toSession({ agent, project }: AgentEntry): Session {
  const pending = (agent.pendingPermissions ?? []).map((request) => ({
    id: request.id,
    kind: request.kind,
    text: requestText(request),
  }));
  const failed = agent.status === "error" || agent.attentionReason === "error";
  const signature = [
    failed ? "error" : (agent.attentionReason ?? ""),
    agent.attentionTimestamp ?? "",
    agent.lastUserMessageAt ?? "",
  ].join("|");
  const acked = agent.metadata?.[ACK_KEY] === signature;
  const busy =
    agent.status === "running" ||
    agent.status === "initializing" ||
    (agent.backgroundWork?.count ?? 0) > 0 ||
    (agent.waitingOn ?? 0) > 0;

  let bucket: Bucket = "idle";
  if (agent.archivedAt) bucket = "idle";
  else if (pending.length > 0) bucket = "need";
  else if (busy) bucket = "running";
  else if (failed && !acked) bucket = "need";
  else if (agent.attentionReason === "finished" && !acked) bucket = "review";

  return {
    id: agent.id,
    parentId: agent.labels?.[PARENT_LABEL]?.trim() || null,
    workspaceId: agent.workspaceId ?? agent.cwd,
    workspaceName: project?.workspaceName || agent.cwd.split("/").pop() || agent.cwd,
    projectName: project?.projectName || agent.cwd.split("/").pop() || agent.cwd,
    branch: project?.checkout?.currentBranch ?? null,
    title: agent.title?.trim() || `세션 ${agent.id.slice(0, 7)}`,
    provider: agent.provider,
    model: agent.model ?? null,
    status: agent.status,
    background: agent.background === true,
    archived: Boolean(agent.archivedAt),
    pending,
    error: failed ? (agent.lastError ?? "오류로 멈췄습니다") : null,
    signature,
    bucket,
    lastActivityAt: latest(agent.lastUserMessageAt, agent.attentionTimestamp) ?? agent.createdAt,
  };
}

function latest(...times: (string | null | undefined)[]): string | null {
  return times.reduce<string | null>((best, time) => (time && (!best || time > best) ? time : best), null);
}

export interface Tree {
  session: Session;
  children: Tree[];
}

/** 부모가 목록에 없으면 뿌리로 올린다. 순환 기록이 있어도 모든 세션이 정확히 한 번 나온다. */
export function buildTrees(sessions: readonly Session[]): Tree[] {
  const byId = new Map(sessions.map((session) => [session.id, session]));
  const children = new Map<string, Session[]>();
  const roots: Session[] = [];
  for (const session of sessions) {
    if (session.parentId && session.parentId !== session.id && byId.has(session.parentId)) {
      children.set(session.parentId, [...(children.get(session.parentId) ?? []), session]);
    } else roots.push(session);
  }
  const seen = new Set<string>();
  const grow = (session: Session): Tree => {
    seen.add(session.id);
    const kids: Tree[] = [];
    for (const child of children.get(session.id) ?? []) if (!seen.has(child.id)) kids.push(grow(child));
    return { session, children: kids };
  };
  const trees = roots.map(grow);
  for (const session of sessions) if (!seen.has(session.id)) trees.push(grow(session));
  return trees;
}

export function flatten(tree: Tree): Session[] {
  return [tree.session, ...tree.children.flatMap(flatten)];
}

/**
 * 트리 하나가 놓일 열. 하위가 막히면 끌어올리고, 하위가 아직 돌면 실행 중으로 본다.
 * 하위의 「결과 미확인」은 부모가 받아 쓰는 결과라서 열을 바꾸지 않는다.
 */
export function treeBucket(tree: Tree): Bucket {
  const all = flatten(tree);
  if (all.some((session) => session.bucket === "need")) return "need";
  if (all.some((session) => session.bucket === "running")) return "running";
  return tree.session.bucket;
}

export function countBuckets(trees: readonly Tree[]): Record<Bucket, number> {
  const counts: Record<Bucket, number> = { need: 0, review: 0, running: 0, idle: 0 };
  for (const tree of trees) counts[treeBucket(tree)] += 1;
  return counts;
}

export function matches(tree: Tree, query: string): boolean {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  return flatten(tree).some((s) =>
    `${s.title} ${s.workspaceName} ${s.projectName} ${s.branch ?? ""}`.toLowerCase().includes(needle),
  );
}

/** 마지막 응답 글. 조각으로 온 메시지는 이어 붙인다. */
export function lastReply(items: readonly { type: string; text?: string }[]): string {
  let text = "";
  for (let i = items.length - 1; i >= 0; i -= 1) {
    const item = items[i]!;
    if (item.type === "assistant_message") text = (item.text ?? "") + text;
    else if (text) break;
  }
  return text.trim();
}
