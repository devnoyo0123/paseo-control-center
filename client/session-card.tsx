import { type PluginSurfaceProps, usePaseo } from "@getpaseo/plugin/client";
import { Icon, ProviderIcon, useToast } from "@getpaseo/plugin/client/ui";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { ACK_KEY, BUCKET_LABEL, clip, flatten, lastReply, type Session, type Tree } from "../shared/fleet";
import { useTitles } from "./titles";
import { ago, bucketColor, Button, sizes, type Theme } from "./ui";

type Navigation = PluginSurfaceProps["navigation"];

/** 확인이 필요한 카드에만 마지막 응답을 붙인다. */
function useReply(session: Session): string {
  const paseo = usePaseo();
  const query = useQuery({
    queryKey: ["control-center", "reply", session.id, session.signature],
    enabled: session.bucket === "review",
    staleTime: Number.POSITIVE_INFINITY,
    queryFn: async () => {
      const page = await paseo.agents
        .ref(session.id)
        .timeline.refetch({ direction: "tail", limit: 20, projection: "projected" });
      return clip(lastReply(page.entries.map(({ item }) => item as { type: string; text?: string })), 240);
    },
  });
  return query.data ?? "";
}

export function SessionCard({ tree, theme, now, navigation }: { tree: Tree; theme: Theme; now: number; navigation: Navigation }) {
  const { session } = tree;
  const paseo = usePaseo();
  const toast = useToast();
  const [toggled, setToggled] = useState<boolean | null>(null);
  const reply = useReply(session);
  const children = flatten(tree).slice(1);
  const urgent = children.filter((child) => child.bucket === "need").length;
  const active = children.filter((child) => child.bucket === "running").length;
  // 막힌 하위가 있으면 이유가 바로 보이게 펼쳐 둔다. 직접 접고 편 것이 우선한다.
  const open = toggled ?? urgent > 0;
  const font = sizes(theme);
  const detail = session.pending[0]?.text ?? (session.bucket === "need" ? session.error : null) ?? reply;
  const canAck = session.pending.length === 0 && (session.bucket === "review" || session.bucket === "need");
  const ack = useMutation({
    mutationFn: () => paseo.agents.ref(session.id).setMetadata({ [ACK_KEY]: session.signature }),
    onError: (error) => toast.error(`확인 처리를 못 했습니다: ${error.message}`),
  });

  const titles = useTitles({ agentId: session.id, title: session.title, theme });

  return (
    <View style={{ borderRadius: 8, borderWidth: 1, borderColor: theme.colors.border, backgroundColor: theme.colors.surface1 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${session.title} 열기, ${BUCKET_LABEL[session.bucket]}`}
        onPress={() => navigation?.openAgent({ agentId: session.id })}
        style={{ padding: 10, gap: 6 }}
      >
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <ProviderIcon provider={session.provider} size={13} color={theme.colors.foregroundMuted} />
          <Text numberOfLines={1} style={{ flex: 1, color: theme.colors.foreground, fontSize: font.base, fontWeight: "600" }}>
            {session.title}
          </Text>
          <Text style={{ color: theme.colors.foregroundMuted, fontSize: font.sm }}>{ago(session.lastActivityAt, now)}</Text>
        </View>
        {detail ? (
          <Text numberOfLines={3} style={{ color: session.bucket === "need" ? bucketColor(theme, "need") : theme.colors.foregroundMuted, fontSize: font.sm }}>
            {detail}
          </Text>
        ) : null}
        <Text numberOfLines={1} style={{ color: theme.colors.foregroundMuted, fontSize: font.sm }}>
          {[session.provider, session.model, session.archived ? "보관됨" : null, session.background ? "백그라운드" : null]
            .filter(Boolean)
            .join(" · ")}
        </Text>
      </Pressable>
      {canAck || !session.archived ? (
        <View style={{ gap: 8, paddingHorizontal: 10, paddingBottom: 10 }}>
          <View style={{ flexDirection: "row", justifyContent: "flex-end", gap: 8 }}>
            {session.archived ? null : titles.button}
            {canAck ? <Button theme={theme} icon="Check" label="확인함" disabled={ack.isPending} onPress={() => ack.mutate()} /> : null}
          </View>
          {titles.panel}
        </View>
      ) : null}
      {children.length > 0 ? (
        <View style={{ borderTopWidth: 1, borderColor: theme.colors.border }}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`하위 세션 ${children.length}개 ${open ? "접기" : "펼치기"}`}
            onPress={() => setToggled(!open)}
            style={{ flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 10, paddingVertical: 7 }}
          >
            <Icon name={open ? "ChevronDown" : "ChevronRight"} size={12} color={theme.colors.foregroundMuted} />
            <Text style={{ color: urgent ? bucketColor(theme, "need") : theme.colors.foregroundMuted, fontSize: font.sm }}>
              {[`하위 세션 ${children.length}개`, urgent ? `반응 필요 ${urgent}` : null, active ? `실행 중 ${active}` : null]
                .filter(Boolean)
                .join(" · ")}
            </Text>
          </Pressable>
          {open
            ? children.map((child) => (
                <Pressable
                  key={child.id}
                  accessibilityRole="button"
                  accessibilityLabel={`${child.title} 열기, ${BUCKET_LABEL[child.bucket]}`}
                  onPress={() => navigation?.openAgent({ agentId: child.id })}
                  style={{ flexDirection: "row", alignItems: "center", gap: 6, paddingLeft: 26, paddingRight: 10, paddingVertical: 6 }}
                >
                  <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: bucketColor(theme, child.bucket) }} />
                  <View style={{ flex: 1 }}>
                    <Text numberOfLines={1} style={{ color: theme.colors.foreground, fontSize: font.sm }}>
                      {child.title}
                    </Text>
                    <Text numberOfLines={2} style={{ color: bucketColor(theme, child.bucket), fontSize: font.sm }}>
                      {child.bucket === "need" ? (child.pending[0]?.text ?? child.error) : BUCKET_LABEL[child.bucket]}
                    </Text>
                  </View>
                </Pressable>
              ))
            : null}
        </View>
      ) : null}
    </View>
  );
}
