import type { PluginSurfaceProps } from "@getpaseo/plugin/client";
import { Icon, TextInput } from "@getpaseo/plugin/client/ui";
import { type ReactNode, useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";
import type { Bucket } from "../shared/fleet";
import type { Fleet } from "./use-fleet";

export type Theme = PluginSurfaceProps["theme"];

export function bucketColor(theme: Theme, bucket: Bucket): string {
  if (bucket === "need") return theme.colors.statusDanger;
  if (bucket === "review") return theme.colors.statusWarning;
  if (bucket === "running") return theme.colors.statusSuccess;
  return theme.colors.foregroundMuted;
}

export function sizes(theme: Theme) {
  return { sm: theme.fontSize?.sm ?? 12, base: theme.fontSize?.base ?? 14 };
}

export function ago(iso: string, now: number): string {
  const minutes = Math.max(0, Math.floor((now - Date.parse(iso)) / 60_000));
  if (minutes < 1) return "방금";
  if (minutes < 60) return `${minutes}분 전`;
  if (minutes < 60 * 24) return `${Math.floor(minutes / 60)}시간 전`;
  return `${Math.floor(minutes / (60 * 24))}일 전`;
}

export function useNow(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);
  return now;
}

export function Button(props: {
  theme: Theme;
  label: string;
  icon?: string;
  onPress(): void;
  active?: boolean;
  primary?: boolean;
  disabled?: boolean;
}) {
  const { theme, label, icon, onPress, active, primary, disabled } = props;
  const color = primary ? theme.colors.accentForeground : active === false ? theme.colors.foregroundMuted : theme.colors.foreground;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled, selected: active }}
      disabled={disabled}
      onPress={onPress}
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
        paddingHorizontal: 10,
        paddingVertical: 6,
        borderRadius: 6,
        borderWidth: 1,
        borderColor: primary ? theme.colors.accent : theme.colors.border,
        backgroundColor: primary ? theme.colors.accent : active ? theme.colors.surface2 : theme.colors.surface1,
        opacity: disabled ? 0.5 : 1,
      }}
    >
      {icon ? <Icon name={icon} size={13} color={color} /> : null}
      <Text style={{ color, fontSize: sizes(theme).sm }}>{label}</Text>
    </Pressable>
  );
}

export function SearchBox(props: { theme: Theme; value: string; onChange(value: string): void }) {
  const { theme } = props;
  return (
    <TextInput
      accessibilityLabel="세션 검색"
      placeholder="세션 검색"
      placeholderTextColor={theme.colors.foregroundMuted}
      value={props.value}
      onChangeText={props.onChange}
      style={{
        flexGrow: 1,
        flexShrink: 1,
        minWidth: 140,
        maxWidth: 320,
        paddingHorizontal: 10,
        paddingVertical: 6,
        borderRadius: 6,
        borderWidth: 1,
        borderColor: theme.colors.border,
        backgroundColor: theme.colors.surface1,
        color: theme.colors.foreground,
        fontSize: sizes(theme).sm,
      }}
    />
  );
}

export function Toolbar({ theme, children }: { theme: Theme; children: ReactNode }) {
  return (
    <View
      style={{
        flexDirection: "row",
        flexWrap: "wrap",
        alignItems: "center",
        gap: 8,
        padding: 12,
        borderBottomWidth: 1,
        borderColor: theme.colors.border,
      }}
    >
      {children}
    </View>
  );
}

export function LiveState({ theme, fleet }: { theme: Theme; fleet: Fleet }) {
  const [label, color] =
    fleet.status === "live"
      ? ["실시간", theme.colors.statusSuccess]
      : fleet.status === "loading"
        ? ["불러오는 중", theme.colors.foregroundMuted]
        : ["연결 끊김 · 다시 시도 중", theme.colors.statusDanger];
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
      <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: color }} />
      <Text style={{ color: theme.colors.foregroundMuted, fontSize: sizes(theme).sm }}>{label}</Text>
    </View>
  );
}

export function Notice({ theme, children }: { theme: Theme; children: string }) {
  return (
    <Text style={{ color: theme.colors.foregroundMuted, fontSize: sizes(theme).base, padding: 24, textAlign: "center" }}>
      {children}
    </Text>
  );
}
