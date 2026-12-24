import { useRpc } from "@getpaseo/plugin/client";
import { useToast } from "@getpaseo/plugin/client/ui";
import { useMutation } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { Pressable, Text, View } from "react-native";
import { titlesRename, titlesSuggest } from "../shared/titles";
import { Button, sizes, type Theme } from "./ui";

/** 「제목 추천」 버튼과 후보 목록. 카드 안에서 놓는 자리가 달라 따로 돌려준다. */
export function useTitles(props: { agentId: string; title: string; theme: Theme }): { button: ReactNode; panel: ReactNode } {
  const { agentId, title, theme } = props;
  const toast = useToast();
  const suggest = useRpc(titlesSuggest);
  const rename = useRpc(titlesRename);
  const font = sizes(theme);
  const make = useMutation({ mutationFn: () => suggest({ agentId }) });
  const apply = useMutation({
    mutationFn: (next: string) => rename({ agentId, title: next }),
    onSuccess: () => make.reset(),
    onError: (error) => toast.error(`제목을 바꾸지 못했습니다: ${error.message}`),
  });
  const titles = make.data?.titles;

  const button = titles ? null : (
    <Button theme={theme} icon="Tag" label={make.isPending ? "제목 만드는 중" : "제목 추천"} disabled={make.isPending} onPress={() => make.mutate()} />
  );
  const panel = titles ? (
    <View style={{ padding: 10, gap: 6, borderRadius: 8, borderWidth: 1, borderColor: theme.colors.border, backgroundColor: theme.colors.surface1 }}>
      <Text style={{ color: theme.colors.foreground, fontSize: font.base, fontWeight: "600" }}>이 제목으로 바꿀까요?</Text>
      <Text numberOfLines={1} style={{ color: theme.colors.foregroundMuted, fontSize: font.sm }}>지금: {title}</Text>
      {titles.map((next) => (
        <Pressable
          key={next}
          accessibilityRole="button"
          accessibilityLabel={`제목을 ${next} 로 바꾸기`}
          disabled={apply.isPending}
          onPress={() => apply.mutate(next)}
          style={{ padding: 8, borderRadius: 6, borderWidth: 1, borderColor: theme.colors.border, backgroundColor: theme.colors.surface0, opacity: apply.isPending ? 0.5 : 1 }}
        >
          <Text style={{ color: theme.colors.foreground, fontSize: font.base }}>{next}</Text>
        </Pressable>
      ))}
      <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "flex-end", gap: 8 }}>
        <Button theme={theme} icon="RefreshCw" label="다시" disabled={apply.isPending} onPress={() => make.mutate()} />
        <Button theme={theme} icon="X" label="그대로 두기" disabled={apply.isPending} onPress={() => make.reset()} />
      </View>
    </View>
  ) : make.isError ? (
    <Text style={{ color: theme.colors.statusDanger, fontSize: font.sm }}>제목을 만들지 못했습니다: {make.error.message}</Text>
  ) : null;
  return { button, panel };
}
