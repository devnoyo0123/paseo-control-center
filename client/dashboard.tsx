import type { PluginScreenProps } from "@getpaseo/plugin/client";
import { useMemo, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { type Bucket, BUCKET_LABEL, BUCKETS, countBuckets, matches, type Tree, treeBucket } from "../shared/fleet";
import { SessionCard } from "./session-card";
import { bucketColor, Button, LiveState, Notice, SearchBox, sizes, Toolbar, useNow } from "./ui";
import { useFleet } from "./use-fleet";

interface Row {
  id: string;
  name: string;
  project: string;
  branch: string | null;
  cells: Record<Bucket, Tree[]>;
}

/** 급한 워크스페이스가 위로 온다. 같은 급이면 최근 활동 순서를 지킨다. */
export function toRows(trees: readonly Tree[]): Row[] {
  const rows = new Map<string, Row>();
  for (const tree of trees) {
    const s = tree.session;
    let row = rows.get(s.workspaceId);
    if (!row) {
      row = {
        id: s.workspaceId,
        name: s.workspaceName,
        project: s.projectName,
        branch: s.branch,
        cells: { need: [], review: [], running: [], idle: [] },
      };
      rows.set(s.workspaceId, row);
    }
    row.cells[treeBucket(tree)].push(tree);
  }
  const rank = (row: Row) => BUCKETS.findIndex((bucket) => row.cells[bucket].length > 0);
  return [...rows.values()].sort((a, b) => rank(a) - rank(b));
}

export function Dashboard({ theme, layout, navigation }: PluginScreenProps) {
  const [query, setQuery] = useState("");
  const [archived, setArchived] = useState(false);
  const [background, setBackground] = useState(false);
  const fleet = useFleet({ archived, background });
  const now = useNow();
  const font = sizes(theme);
  const trees = useMemo(() => fleet.trees.filter((tree) => matches(tree, query)), [fleet.trees, query]);
  const rows = useMemo(() => toRows(trees), [trees]);
  const counts = useMemo(() => countBuckets(trees), [trees]);
  const card = (tree: Tree) => <SessionCard key={tree.session.id} tree={tree} theme={theme} now={now} navigation={navigation} />;

  const workspace = (row: Row) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`워크스페이스 ${row.name} 열기`}
      onPress={() => navigation?.openWorkspace({ workspaceId: row.id })}
      style={{ gap: 4 }}
    >
      <Text numberOfLines={1} style={{ color: theme.colors.foregroundMuted, fontSize: font.sm }}>{row.project}</Text>
      <Text numberOfLines={2} style={{ color: theme.colors.foreground, fontSize: font.base, fontWeight: "600" }}>{row.name}</Text>
      {row.branch ? (
        <Text numberOfLines={1} style={{ color: theme.colors.foregroundMuted, fontSize: font.sm }}>{row.branch}</Text>
      ) : null}
    </Pressable>
  );

  let body = null;
  if (fleet.status === "error" && rows.length === 0) body = <Notice theme={theme}>{`세션을 불러오지 못했습니다: ${fleet.error}`}</Notice>;
  else if (fleet.status === "loading") body = <Notice theme={theme}>세션을 불러오는 중입니다</Notice>;
  else if (rows.length === 0) body = <Notice theme={theme}>{query ? "검색 결과가 없습니다" : "세션이 없습니다"}</Notice>;
  else if (layout.compact) {
    // 좁은 화면에서는 표 대신 급한 순서로 세로로 쌓는다.
    body = BUCKETS.filter((bucket) => counts[bucket] > 0).map((bucket) => (
      <View key={bucket} style={{ padding: 12, gap: 10 }}>
        <Text style={{ color: bucketColor(theme, bucket), fontSize: font.base, fontWeight: "600" }}>
          {BUCKET_LABEL[bucket]} {counts[bucket]}
        </Text>
        {rows.filter((row) => row.cells[bucket].length > 0).map((row) => (
          <View key={row.id} style={{ gap: 8 }}>
            {workspace(row)}
            {row.cells[bucket].map(card)}
          </View>
        ))}
      </View>
    ));
  } else {
    body = rows.map((row) => (
      <View key={row.id} style={{ flexDirection: "row", borderBottomWidth: 1, borderColor: theme.colors.border }}>
        <View style={{ width: 180, padding: 12 }}>{workspace(row)}</View>
        {BUCKETS.map((bucket) => (
          <View key={bucket} style={{ flex: 1, minWidth: 0, padding: 8, gap: 8, borderLeftWidth: 1, borderColor: theme.colors.border }}>
            {row.cells[bucket].map(card)}
          </View>
        ))}
      </View>
    ));
  }

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.surface0 }}>
      <Toolbar theme={theme}>
        <SearchBox theme={theme} value={query} onChange={setQuery} />
        <Button theme={theme} icon="Archive" label="보관 포함" active={archived} onPress={() => setArchived((v) => !v)} />
        <Button theme={theme} icon="EyeOff" label="백그라운드 포함" active={background} onPress={() => setBackground((v) => !v)} />
        <LiveState theme={theme} fleet={fleet} />
      </Toolbar>
      {layout.compact ? null : (
        <View style={{ flexDirection: "row", borderBottomWidth: 1, borderColor: theme.colors.border }}>
          <Text style={{ width: 180, padding: 12, color: theme.colors.foregroundMuted, fontSize: font.sm }}>워크스페이스 {rows.length}</Text>
          {BUCKETS.map((bucket) => (
            <Text key={bucket} style={{ flex: 1, padding: 12, color: bucketColor(theme, bucket), fontSize: font.sm, fontWeight: "600" }}>
              {BUCKET_LABEL[bucket]} {counts[bucket]}
            </Text>
          ))}
        </View>
      )}
      <ScrollView style={{ flex: 1 }}>{body}</ScrollView>
    </View>
  );
}
