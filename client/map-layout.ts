import type { Session, Tree } from "../shared/fleet";

export const NODE_W = 190;
export const NODE_H = 64;
const GAP_X = 14;
const GAP_Y = 36;
const PAD = 14;
const HEADER = 30;
const GROUP_GAP = 20;

export interface Node {
  tree: Tree;
  x: number;
  y: number;
}
export interface Edge {
  key: string;
  child: Session;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
}
export interface Group {
  id: string;
  title: string;
  x: number;
  y: number;
  w: number;
  h: number;
  nodes: Node[];
  edges: Edge[];
}
export interface MapLayout {
  groups: Group[];
  width: number;
  height: number;
}

interface Block {
  nodes: Node[];
  edges: Edge[];
  w: number;
  h: number;
  /** 뿌리 노드의 가운데 x */
  center: number;
}

function place(tree: Tree): Block {
  if (tree.children.length === 0) return { nodes: [{ tree, x: 0, y: 0 }], edges: [], w: NODE_W, h: NODE_H, center: NODE_W / 2 };
  const nodes: Node[] = [];
  const edges: Edge[] = [];
  const centers: number[] = [];
  const top = NODE_H + GAP_Y;
  let x = 0;
  let h = 0;
  for (const child of tree.children) {
    const block = place(child);
    nodes.push(...block.nodes.map((n) => ({ ...n, x: n.x + x, y: n.y + top })));
    edges.push(
      ...block.edges.map((e) => ({ ...e, fromX: e.fromX + x, toX: e.toX + x, fromY: e.fromY + top, toY: e.toY + top })),
    );
    centers.push(x + block.center);
    x += block.w + GAP_X;
    h = Math.max(h, block.h);
  }
  const w = x - GAP_X;
  const center = (centers[0]! + centers[centers.length - 1]!) / 2;
  nodes.push({ tree, x: center - NODE_W / 2, y: 0 });
  tree.children.forEach((child, i) =>
    edges.push({ key: child.session.id, child: child.session, fromX: center, fromY: NODE_H, toX: centers[i]!, toY: top }),
  );
  return { nodes, edges, w, h: top + h, center };
}

/** 뿌리 세션의 워크스페이스별로 상자를 만들고, maxWidth 를 넘으면 다음 줄로 넘긴다. */
export function layoutMap(trees: readonly Tree[], maxWidth: number): MapLayout {
  const byWorkspace = new Map<string, Tree[]>();
  for (const tree of trees) {
    const id = tree.session.workspaceId;
    byWorkspace.set(id, [...(byWorkspace.get(id) ?? []), tree]);
  }
  const groups: Group[] = [];
  let x = 0;
  let y = 0;
  let rowH = 0;
  let width = 0;
  for (const [id, members] of byWorkspace) {
    const nodes: Node[] = [];
    const edges: Edge[] = [];
    const inner = Math.max(NODE_W, maxWidth - PAD * 2);
    let bx = 0;
    let by = 0;
    let lineH = 0;
    let w = 0;
    for (const block of members.map(place)) {
      if (bx > 0 && bx + block.w > inner) {
        bx = 0;
        by += lineH + GAP_Y;
        lineH = 0;
      }
      const dx = bx + PAD;
      const dy = by + HEADER;
      nodes.push(...block.nodes.map((n) => ({ ...n, x: n.x + dx, y: n.y + dy })));
      edges.push(...block.edges.map((e) => ({ ...e, fromX: e.fromX + dx, toX: e.toX + dx, fromY: e.fromY + dy, toY: e.toY + dy })));
      w = Math.max(w, bx + block.w);
      lineH = Math.max(lineH, block.h);
      bx += block.w + GAP_X;
    }
    const group = { w: w + PAD * 2, h: by + lineH + HEADER + PAD };
    if (x > 0 && x + group.w > maxWidth) {
      x = 0;
      y += rowH + GROUP_GAP;
      rowH = 0;
    }
    const s = members[0]!.session;
    groups.push({ id, title: `${s.projectName} / ${s.workspaceName}`, x, y, ...group, nodes, edges });
    width = Math.max(width, x + group.w);
    rowH = Math.max(rowH, group.h);
    x += group.w + GROUP_GAP;
  }
  return { groups, width, height: y + rowH };
}
