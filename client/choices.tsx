import { type PluginChatFooterItemProps, type PluginClientContext, useAgent, usePaseo, useRpc, useSettings } from "@getpaseo/plugin/client";
import { TextInput } from "@getpaseo/plugin/client/ui";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { type Choices, choicePreferences, choicesGet, withReply } from "../shared/choices";
import { isScreenAgent } from "./quote";
import { Button, sizes, type Theme } from "./ui";

/** 선택지에 없는 답. 직접 쓴 글이라 입력창을 거치지 않고 바로 보낸다. */
function OwnReply({ theme, send }: { theme: Theme; send(text: string): Promise<unknown> }) {
  const [text, setText] = useState("");
  const font = sizes(theme);
  const sending = useMutation({ mutationFn: send, onSuccess: () => setText("") });
  const ready = text.trim().length > 0 && !sending.isPending;
  const submit = () => {
    if (ready) sending.mutate(text.trim());
  };
  return (
    <View style={{ gap: 4 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <TextInput
          accessibilityLabel="직접 답하기"
          placeholder="직접 답하기"
          placeholderTextColor={theme.colors.foregroundMuted}
          value={text}
          onChangeText={setText}
          onSubmitEditing={submit}
          style={{ flex: 1, minWidth: 0, paddingHorizontal: 10, paddingVertical: 8, borderRadius: 6, borderWidth: 1, borderColor: theme.colors.border, backgroundColor: theme.colors.surface0, color: theme.colors.foreground, fontSize: font.base }}
        />
        <Button theme={theme} primary icon="Send" label={sending.isPending ? "보내는 중" : "보내기"} disabled={!ready} onPress={submit} />
      </View>
      {sending.isError ? (
        <Text style={{ color: theme.colors.statusDanger, fontSize: font.sm }}>보내지 못했습니다: {sending.error.message}</Text>
      ) : null}
    </View>
  );
}

function Card(props: { choices: Choices; theme: Theme; busy: boolean; pick(reply: string): void; send(text: string): Promise<unknown>; again(): void; close(): void }) {
  const { choices, theme, busy, pick, send, again, close } = props;
  const font = sizes(theme);
  return (
    <View style={{ padding: 12, gap: 8, borderRadius: 8, borderWidth: 1, borderColor: theme.colors.border, backgroundColor: theme.colors.surface1 }}>
      <Text style={{ color: theme.colors.foreground, fontSize: font.base, fontWeight: "600" }}>
        {choices.options.length > 0 ? `결정할 것: ${choices.decision}` : `정할 것이 없습니다. ${choices.decision}`}
      </Text>
      {choices.options.map((option, index) => (
        <Pressable
          key={index}
          accessibilityRole="button"
          accessibilityLabel={`${option.label} 답장을 입력창에 넣기`}
          onPress={() => pick(option.reply)}
          style={{ padding: 10, gap: 3, borderRadius: 6, borderWidth: 1, borderColor: option.recommended ? theme.colors.accent : theme.colors.border, backgroundColor: theme.colors.surface0 }}
        >
          <Text style={{ color: theme.colors.foreground, fontSize: font.base, fontWeight: "600" }}>
            {index + 1}. {option.label}
            {option.recommended ? " (추천)" : ""}
          </Text>
          <Text style={{ color: theme.colors.foregroundMuted, fontSize: font.sm }}>장점: {option.pro}</Text>
          <Text style={{ color: theme.colors.foregroundMuted, fontSize: font.sm }}>단점: {option.con}</Text>
        </Pressable>
      ))}
      {choices.options.length > 0 ? <OwnReply theme={theme} send={send} /> : null}
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "flex-end", gap: 8 }}>
        {choices.options.length > 0 ? (
          <Text style={{ flex: 1, color: theme.colors.foregroundMuted, fontSize: font.sm }}>선택지를 누르면 답장이 입력창에 들어갑니다.</Text>
        ) : null}
        <Button theme={theme} icon="RefreshCw" label={busy ? "만드는 중" : "다시"} disabled={busy} onPress={again} />
        <Button theme={theme} icon="X" label="닫기" onPress={close} />
      </View>
    </View>
  );
}

export function registerChoices(client: PluginClientContext): () => void {
  const picked = new Map<string, string>();
  const pick = async (agentId: string, reply: string) => {
    const composer = client.composers({ agentId })[0];
    if (!composer) return;
    composer.setPrompt(withReply(composer.prompt, reply.trim(), picked.get(agentId)));
    picked.set(agentId, reply.trim());
    // Operator 화면에서 focus() 를 부르면 화면이 워크스페이스 탭으로 넘어간다.
    if (!isScreenAgent(agentId)) await composer.focus();
  };

  function ChoicesFooter({ agentId, host, theme }: PluginChatFooterItemProps) {
    const paseo = usePaseo();
    const cache = useQueryClient();
    const get = useRpc(choicesGet);
    const settings = useSettings(choicePreferences);
    const auto = settings.status === "ready" && settings.values.auto;
    const agent = useAgent(agentId, (a) => ({ status: a.status }));
    const busy = !agent || agent.status === "running" || agent.status === "initializing";
    const key = ["control-center", "choices", host.id, agentId];
    const state = useQuery({ queryKey: key, enabled: !busy, queryFn: () => get({ agentId, mode: "peek" }) });
    const make = useMutation({
      mutationFn: (mode: "create" | "again") => get({ agentId, mode }),
      onSuccess: (next) => cache.setQueryData(key, next),
    });
    const { mutate, reset } = make;

    // 보고 있는 동안 답변이 끝났을 때만 자동으로 만든다. 예전 대화를 열기만 해서는 만들지 않는다.
    const wasBusy = useRef(false);
    useEffect(() => {
      if (busy) {
        wasBusy.current = Boolean(agent);
        reset();
        cache.removeQueries({ queryKey: key });
      } else if (wasBusy.current) {
        wasBusy.current = false;
        if (auto) mutate("create");
      }
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [busy]);

    if (busy || !state.data?.available) return null;
    const { choices } = state.data;
    const font = sizes(theme);
    return (
      <View style={{ paddingVertical: 8, gap: 8 }}>
        {choices ? (
          <Card
            choices={choices}
            theme={theme}
            busy={make.isPending}
            pick={(reply) => void pick(agentId, reply).catch((error) => console.error("입력창에 넣지 못했습니다:", error))}
            send={(text) => paseo.agents.ref(agentId).send(text, { activeTurnBehavior: "queue" })}
            again={() => mutate("again")}
            close={() => cache.setQueryData(key, { available: true, choices: null })}
          />
        ) : (
          <View style={{ flexDirection: "row" }}>
            <Button theme={theme} icon="ListChecks" label={make.isPending ? "선택지 만드는 중" : "선택지 보기"} disabled={make.isPending} onPress={() => mutate("create")} />
          </View>
        )}
        {make.isError ? (
          <Text style={{ color: theme.colors.statusDanger, fontSize: font.sm }}>선택지를 만들지 못했습니다: {make.error.message}</Text>
        ) : null}
      </View>
    );
  }

  return client.addChatFooterItem({ id: "choices", Component: ChoicesFooter });
}
