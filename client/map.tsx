import type { PluginScreenProps } from "@getpaseo/plugin/client";
import { useMemo, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { type Bucket, BUCKET_LABEL, BUCKETS, countBuckets, matches, treeBucket } from "../shared/fleet";
import { type Edge, layoutMap, NODE_H, NODE_W } from "./map-layout";
import { ago, bucketColor, Button, LiveState, Notice, SearchBox, sizes, type Theme, Toolbar, useNow } from "./ui";
import { useFleet } from "./use-fleet";

const MARGIN = 20;
const clampZoom = (value: number) => Math.min(1.5, Math.max(0.3, value));

/** 가로·세로 선 세 개로 부모와 하위를 잇는다(플러그인에서는 SVG 를 그릴 수 없다). */
function Connector({ edge, zoom, theme }: { edge: Edge; zoom: number; theme: Theme }) {
  const running = edge.child.bucket === "running";
  const style = { position: "absolute" as const, backgroundColor: running ? bucketColor(theme, "running") : theme.colors.foregroundMuted, opacity: running ? 1 : 0.5 };
  const t = running ? 2 : 1;
  const mid = (edge.fromY + edge.toY) / 2;
  const left = Math.min(edge.fromX, edge.toX);
  return (
    <>
      <View style={{ ...style, left: edge.fromX * zoom, top: edge.fromY * zoom, width: t, height: (mid - edge.fromY) * zoom }} />
      <View style={{ ...style, left: left * zoom, top: mid * zoom, width: Math.abs(edge.toX - edge.fromX) * zoom + t, height: t }} />
      <View style={{ ...style, left: edge.toX * zoom, top: mid * zoom, width: t, height: (edge.toY - mid) * zoom }} />
    </>
  );
}

export function SessionMap({ theme, navigation }: PluginScreenProps) {
  const [query, setQuery] = useState("");
  const [bucket, setBucket] = useState<Bucket | null>(null);
  const [related, setRelated] = useState(false);
  const [archived, setArchived] = useState(false);
  const [background, setBackground] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [viewport, setViewport] = useState(0);
  const fleet = useFleet({ archived, background });
  const now = useNow();
  const font = sizes(theme);

  const searched = useMemo(
    () => fleet.trees.filter((tree) => matches(tree, query) && (!related || tree.children.length > 0)),
    [fleet.trees, query, related],
  );
  const counts = useMemo(() => countBuckets(searched), [searched]);
  const trees = useMemo(() => (bucket ? searched.filter((tree) => treeBucket(tree) === bucket) : searched), [searched, bucket]);
  const layout = useMemo(() => layoutMap(trees, Math.max(900, viewport - MARGIN * 2)), [trees, viewport]);
  const links = layout.groups.reduce((sum, group) => sum + group.edges.length, 0);

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.surface0 }}>
      <Toolbar theme={theme}>
        <SearchBox theme={theme} value={query} onChange={setQuery} />
        <Button theme={theme} icon="GitFork" label="관계 있는 것만" active={related} onPress={() => setRelated((v) => !v)} />
        <Button theme={theme} icon="Archive" label="보관 포함" active={archived} onPress={() => setArchived((v) => !v)} />
        <Button theme={theme} icon="EyeOff" label="백그라운드 포함" active={background} onPress={() => setBackground((v) => !v)} />
        <LiveState theme={theme} fleet={fleet} />
      </Toolbar>
      <Toolbar theme={theme}>
        {BUCKETS.map((key) => (
          <Button key={key} theme={theme} label={`${BUCKET_LABEL[key]} ${counts[key]}`} active={bucket === key} onPress={() => setBucket((v) => (v === key ? null : key))} />
        ))}
        <Text style={{ color: theme.colors.foregroundMuted, fontSize: font.sm }}>부모→하위 연결 {links}</Text>
        <View style={{ flexDirection: "row", gap: 6, marginLeft: "auto", alignItems: "center" }}>
          <Button theme={theme} label="−" onPress={() => setZoom((v) => clampZoom(v - 0.1))} />
          <Text style={{ color: theme.colors.foregroundMuted, fontSize: font.sm }}>{Math.round(zoom * 100)}%</Text>
          <Button theme={theme} label="+" onPress={() => setZoom((v) => clampZoom(v + 0.1))} />
          <Button
            theme={theme}
            label="너비 맞춤"
            disabled={layout.width === 0}
            onPress={() => setZoom(clampZoom(Math.min(1, (viewport - MARGIN * 2) / layout.width)))}
          />
        </View>
      </Toolbar>
      <View style={{ flex: 1 }} onLayout={(event) => setViewport(event.nativeEvent.layout.width)}>
        {trees.length === 0 ? (
          <Notice theme={theme}>
            {fleet.status === "error"
              ? `세션을 불러오지 못했습니다: ${fleet.error}`
              : fleet.status === "loading"
                ? "세션을 불러오는 중입니다"
                : "조건에 맞는 세션이 없습니다"}
          </Notice>
        ) : (
          <ScrollView style={{ flex: 1 }}>
            <ScrollView horizontal contentContainerStyle={{ padding: MARGIN }}>
              <View style={{ width: layout.width * zoom, height: layout.height * zoom }}>
                {layout.groups.map((group) => (
                  <View
                    key={group.id}
                    style={{
                      position: "absolute",
                      left: group.x * zoom,
                      top: group.y * zoom,
                      width: group.w * zoom,
                      height: group.h * zoom,
                      borderRadius: 8,
                      borderWidth: 1,
                      borderColor: theme.colors.border,
                      backgroundColor: theme.colors.surface1,
                    }}
                  >
                    <Text numberOfLines={1} style={{ position: "absolute", left: 14 * zoom, right: 14 * zoom, top: 7 * zoom, color: theme.colors.foregroundMuted, fontSize: font.sm * zoom }}>
                      {group.title}
                    </Text>
                    {group.edges.map((edge) => (
                      <Connector key={edge.key} edge={edge} zoom={zoom} theme={theme} />
                    ))}
                    {group.nodes.map(({ tree: { session }, x, y }) => (
                      <Pressable
                        key={session.id}
                        accessibilityRole="button"
                        accessibilityLabel={`${session.title} 열기, ${BUCKET_LABEL[session.bucket]}`}
                        onPress={() => navigation?.openAgent({ agentId: session.id })}
                        style={{
                          position: "absolute",
                          left: x * zoom,
                          top: y * zoom,
                          width: NODE_W * zoom,
                          height: NODE_H * zoom,
                          paddingHorizontal: 9 * zoom,
                          justifyContent: "center",
                          gap: 3 * zoom,
                          borderRadius: 6,
                          borderWidth: 1,
                          borderLeftWidth: 4,
                          borderColor: theme.colors.border,
                          borderLeftColor: bucketColor(theme, session.bucket),
                          backgroundColor: theme.colors.surface0,
                          overflow: "hidden",
                        }}
                      >
                        <Text numberOfLines={1} style={{ color: theme.colors.foreground, fontSize: font.sm * zoom, fontWeight: "600" }}>
                          {session.title}
                        </Text>
                        <Text numberOfLines={1} style={{ color: bucketColor(theme, session.bucket), fontSize: font.sm * 0.9 * zoom }}>
                          {BUCKET_LABEL[session.bucket]} · {ago(session.lastActivityAt, now)}
                        </Text>
                        <Text numberOfLines={1} style={{ color: theme.colors.foregroundMuted, fontSize: font.sm * 0.9 * zoom }}>
                          {session.workspaceId === group.id ? (session.model ?? session.provider) : `↗ ${session.workspaceName}`}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                ))}
              </View>
            </ScrollView>
          </ScrollView>
        )}
      </View>
    </View>
  );
}
