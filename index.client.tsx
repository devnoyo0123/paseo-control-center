import { type PluginClientContext, type PluginSidebarItemProps, useRpc } from "@getpaseo/plugin/client";
import { SidebarRow } from "@getpaseo/plugin/client/ui";
import { useQuery } from "@tanstack/react-query";
import { Text } from "react-native";
import { registerChoices } from "./client/choices";
import { Dashboard } from "./client/dashboard";
import { SessionMap } from "./client/map";
import { Operator } from "./client/operator";
import { registerQuote } from "./client/quote";
import { ChoiceSettings, OperatorSettings, TitleSettings } from "./client/settings";
import { registerTabMenu } from "./client/tab-menu";
import { useFleet } from "./client/use-fleet";
import { operatorState } from "./shared/contracts";
import { countBuckets } from "./shared/fleet";

function Count({ value, color }: { value: number; color: string }) {
  return value > 0 ? <Text style={{ color, fontSize: 12, fontWeight: "600" }}>{value}</Text> : null;
}

function DashboardItem({ theme, currentScreen, openScreen }: PluginSidebarItemProps) {
  const { need } = countBuckets(useFleet().trees);
  return (
    <SidebarRow
      icon="LayoutDashboard"
      active={currentScreen?.screenId === "dashboard"}
      trailing={<Count value={need} color={theme.colors.statusDanger} />}
      onPress={() => openScreen({ screenId: "dashboard" })}
    />
  );
}

function OperatorItem({ theme, host, currentScreen, openScreen }: PluginSidebarItemProps) {
  const read = useRpc(operatorState);
  // 사이드바는 늘 떠 있으므로, 이 조회가 데몬 쪽 막힘·오류 감시도 켠다.
  const state = useQuery({ queryKey: ["control-center", "operator", host.id], queryFn: () => read({}), refetchInterval: 15_000 });
  const pending = (state.data?.proposals ?? []).filter((item) => item.status === "pending").length;
  return (
    <SidebarRow
      icon="MessagesSquare"
      active={currentScreen?.screenId === "operator"}
      trailing={<Count value={pending} color={theme.colors.statusWarning} />}
      onPress={() => openScreen({ screenId: "operator" })}
    />
  );
}

function MapItem({ currentScreen, openScreen }: PluginSidebarItemProps) {
  return <SidebarRow icon="Network" active={currentScreen?.screenId === "map"} onPress={() => openScreen({ screenId: "map" })} />;
}

export default function contribute(client: PluginClientContext) {
  const screens = [
    { id: "dashboard", title: "Dashboard", icon: "LayoutDashboard", Screen: Dashboard, Item: DashboardItem },
    { id: "operator", title: "Operator", icon: "MessagesSquare", Screen: Operator, Item: OperatorItem },
    { id: "map", title: "Map", icon: "Network", Screen: SessionMap, Item: MapItem },
  ];
  // ⌃⌘+숫자는 macOS 와 Paseo 의 기본 단축키와 겹치지 않는다. Settings → Shortcuts 에서 바꿀 수 있다.
  for (const [index, { id, title, icon, Screen, Item }] of screens.entries()) {
    client.addScreen({ id, title, Component: Screen });
    client.addSidebarHeaderItem({ id, title, Component: Item });
    client.addAction({
      id: `open-${id}`,
      title: `${title} 열기`,
      icon,
      context: "global",
      run: ({ openScreen }) => openScreen({ screenId: id }),
    });
    client.addKeybinding({ action: `open-${id}`, combo: `Cmd+Ctrl+${index + 1}` });
    client.addCommandCenterItem({ id: `open-${id}`, action: `open-${id}` });
  }
  client.addSettingsScreen({ id: "operator", title: "Operator", icon: "MessagesSquare", Component: OperatorSettings });
  client.addSettingsScreen({ id: "choices", title: "선택지 제안", icon: "ListChecks", Component: ChoiceSettings });
  client.addSettingsScreen({ id: "titles", title: "제목 추천", icon: "Tag", Component: TitleSettings });
  const stopChoices = registerChoices(client);
  const stopQuote = registerQuote(client);
  const stopTabMenu = registerTabMenu(client);
  return () => {
    stopChoices();
    stopQuote();
    stopTabMenu();
  };
}
