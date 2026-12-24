import { type PluginScreenProps, useRpc } from "@getpaseo/plugin/client";
import { AgentChat, useToast } from "@getpaseo/plugin/client/ui";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { ScrollView, Text, View } from "react-native";
import { MODELS, operatorStart, operatorState, type Proposal, proposalDecide, type SessionLink } from "../shared/contracts";
import { BUCKET_LABEL, BUCKETS, countBuckets } from "../shared/fleet";
import { setScreenAgent } from "./quote";
import { bucketColor, Button, LiveState, Notice, sizes, type Theme, Toolbar } from "./ui";
import { useFleet } from "./use-fleet";

function ProposalCard(props: { item: Proposal; theme: Theme; busy: boolean; decide(id: string, approve: boolean): void }) {
  const { item, theme, busy, decide } = props;
  const font = sizes(theme);
  return (
    <View style={{ width: "100%", maxWidth: 820, alignSelf: "center", padding: 12, gap: 8, borderRadius: 8, borderWidth: 1, borderColor: theme.colors.statusWarning, backgroundColor: theme.colors.surface1 }}>
      <Text style={{ color: theme.colors.foreground, fontSize: font.base, fontWeight: "600" }}>
        「{item.agentTitle}」({item.workspaceName})에 보낼까요?
      </Text>
      <Text style={{ color: theme.colors.foregroundMuted, fontSize: font.sm }}>{item.reason}</Text>
      {/* 승인하는 글은 줄이지 않고 전부 보여 준다. */}
      <ScrollView style={{ maxHeight: 160, borderRadius: 6, backgroundColor: theme.colors.surface0 }} contentContainerStyle={{ padding: 10 }}>
        <Text selectable style={{ color: theme.colors.foreground, fontSize: font.sm }}>{item.prompt}</Text>
      </ScrollView>
      <View style={{ flexDirection: "row", justifyContent: "flex-end", gap: 8 }}>
        <Button theme={theme} label="거절" disabled={busy} onPress={() => decide(item.id, false)} />
        <Button theme={theme} primary icon="Send" label="보내기" disabled={busy} onPress={() => decide(item.id, true)} />
      </View>
    </View>
  );
}

function LinkCards(props: { items: SessionLink[]; theme: Theme; open(agentId: string): void }) {
  const { items, theme, open } = props;
  const font = sizes(theme);
  return (
    <ScrollView style={{ flexGrow: 0, maxHeight: "35%" }} contentContainerStyle={{ padding: 12, gap: 6 }}>
      {items.map((item) => (
        <View key={item.agentId} style={{ width: "100%", maxWidth: 820, alignSelf: "center", flexDirection: "row", alignItems: "center", gap: 10, padding: 10, borderRadius: 8, borderWidth: 1, borderColor: theme.colors.border, backgroundColor: theme.colors.surface1 }}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text numberOfLines={1} style={{ color: theme.colors.foreground, fontSize: font.base, fontWeight: "600" }}>
              {item.agentTitle}
            </Text>
            <Text numberOfLines={2} style={{ color: theme.colors.foregroundMuted, fontSize: font.sm }}>
              {item.workspaceName} · {item.note}
            </Text>
          </View>
          <Button theme={theme} icon="ArrowUpRight" label="열기" onPress={() => open(item.agentId)} />
        </View>
      ))}
    </ScrollView>
  );
}

export function Operator({ theme, host, openScreen, navigation }: PluginScreenProps) {
  const toast = useToast();
  const client = useQueryClient();
  const fleet = useFleet();
  const counts = countBuckets(fleet.trees);
  const font = sizes(theme);
  const key = ["control-center", "operator", host.id];
  const read = useRpc(operatorState);
  const start = useRpc(operatorStart);
  const decide = useRpc(proposalDecide);
  const state = useQuery({ queryKey: key, queryFn: () => read({}), refetchInterval: 2_000 });
  const starting = useMutation({
    mutationFn: (fresh: boolean) => start({ fresh }),
    onSuccess: (next) => client.setQueryData(key, next),
    onError: (error) => toast.error(`Operator 를 시작하지 못했습니다: ${error.message}`),
  });
  const deciding = useMutation({
    mutationFn: (input: { id: string; approve: boolean }) => decide(input),
    onSuccess: (next, { id }) => {
      client.setQueryData(key, next);
      const item = next.proposals.find((proposal) => proposal.id === id);
      if (item?.status === "sent") toast.show(`「${item.agentTitle}」에 보냈습니다`, { variant: "success" });
      else if (item?.status !== "rejected") toast.error(`보내지 못했습니다: ${item?.note ?? "이미 처리된 제안입니다"}`);
    },
    onError: (error) => toast.error(error.message),
  });
  const pending = (state.data?.proposals ?? []).filter((item) => item.status === "pending");
  const links = state.data?.links ?? [];
  const agentId = state.data?.agentId ?? null;
  useEffect(() => {
    setScreenAgent(agentId);
    return () => setScreenAgent(null);
  }, [agentId]);
  const model = MODELS.find((item) => item.value === state.data?.model)?.label ?? state.data?.model;

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.surface0 }}>
      <Toolbar theme={theme}>
        <LiveState theme={theme} fleet={fleet} />
        {BUCKETS.map((bucket) => (
          <Text key={bucket} style={{ color: bucketColor(theme, bucket), fontSize: font.sm }}>
            {BUCKET_LABEL[bucket]} {counts[bucket]}
          </Text>
        ))}
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginLeft: "auto" }}>
          {model ? <Text style={{ color: theme.colors.foregroundMuted, fontSize: font.sm }}>{model}</Text> : null}
          <Button theme={theme} icon="LayoutDashboard" label="Dashboard" onPress={() => openScreen({ screenId: "dashboard" })} />
          {agentId ? (
            <Button theme={theme} icon="SquarePen" label="새 대화" disabled={starting.isPending} onPress={() => starting.mutate(true)} />
          ) : null}
        </View>
      </Toolbar>
      {pending.length > 0 ? (
        <ScrollView style={{ flexGrow: 0, maxHeight: "50%" }} contentContainerStyle={{ padding: 12, gap: 10 }}>
          {pending.map((item) => (
            <ProposalCard key={item.id} item={item} theme={theme} busy={deciding.isPending} decide={(id, approve) => deciding.mutate({ id, approve })} />
          ))}
        </ScrollView>
      ) : null}
      {links.length > 0 ? (
        <LinkCards items={links} theme={theme} open={(id) => navigation?.openAgent({ agentId: id })} />
      ) : null}
      <View style={{ flex: 1, minHeight: 0 }}>
        {agentId ? (
          <AgentChat key={agentId} agentId={agentId} composer={{ controls: "none", placeholder: "예: 지금 내가 봐야 할 세션 정리해 줘" }} />
        ) : state.isError ? (
          <Notice theme={theme}>{`Operator 상태를 읽지 못했습니다: ${state.error.message}`}</Notice>
        ) : state.isPending ? (
          <Notice theme={theme}>불러오는 중입니다</Notice>
        ) : (
          <View style={{ alignItems: "center", padding: 24, gap: 12 }}>
            <Notice theme={theme}>
              {"모든 Paseo 세션을 살피고 답하는 관제 에이전트입니다.\n세션이 막히거나 실패하면 여기에 보고합니다.\n다른 세션에 보낼 글은 제안만 하고, 카드에서 보내기를 눌러야 전송됩니다."}
            </Notice>
            <Button theme={theme} primary icon="Play" label={starting.isPending ? "시작하는 중" : "Operator 시작"} disabled={starting.isPending} onPress={() => starting.mutate(false)} />
          </View>
        )}
      </View>
    </View>
  );
}
