import { type PluginSurfaceProps, useSettings } from "@getpaseo/plugin/client";
import { SettingsCard, SettingsSection, SettingsSelect, SettingsSwitch } from "@getpaseo/plugin/client/ui";
import { Text } from "react-native";
import { MODELS, preferences } from "../shared/contracts";

export function OperatorSettings({ theme }: PluginSurfaceProps) {
  const settings = useSettings(preferences);
  if (settings.status === "loading") return null;
  if (settings.status !== "ready") {
    return <Text style={{ color: theme.colors.statusDanger }}>설정을 읽지 못했습니다: {String(settings.error)}</Text>;
  }
  const { values, revision, saving, save } = settings;
  return (
    <SettingsSection title="Operator">
      <SettingsCard>
        <SettingsSwitch
          label="막힘·오류 자동 보고"
          hint="세션이 내 입력을 기다리거나 실패하면 20초 뒤 Operator 가 보고합니다. 보고할 때마다 토큰을 씁니다."
          value={values.autoReport}
          disabled={saving}
          onValueChange={(autoReport) => void save({ ...values, autoReport }, revision)}
        />
        <SettingsSelect
          label="모델"
          hint="다음 「새 대화」부터 적용됩니다."
          error={settings.saveError ? String(settings.saveError) : null}
          value={values.model}
          options={MODELS}
          disabled={saving}
          onValueChange={(model) => void save({ ...values, model }, revision)}
        />
      </SettingsCard>
    </SettingsSection>
  );
}
