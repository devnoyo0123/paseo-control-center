import { type PluginSurfaceProps, usePaseo, useSettings } from "@getpaseo/plugin/client";
import { SettingsCard, SettingsSection, SettingsSelect, SettingsSwitch } from "@getpaseo/plugin/client/ui";
import { useQuery } from "@tanstack/react-query";
import { Text } from "react-native";
import { choicePreferences, resolveThinking } from "../shared/choices";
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

export function ChoiceSettings({ theme, host }: PluginSurfaceProps) {
  const paseo = usePaseo();
  const settings = useSettings(choicePreferences);
  const models = useQuery({
    queryKey: ["control-center", "claude-models", host.id],
    queryFn: async () => {
      const result = await paseo.providers.listModels("claude");
      if (result.error) throw new Error(result.error);
      return result.models ?? [];
    },
  });
  if (settings.status === "loading") return null;
  if (settings.status !== "ready") {
    return <Text style={{ color: theme.colors.statusDanger }}>설정을 읽지 못했습니다: {String(settings.error)}</Text>;
  }
  const { values, revision, saving, save } = settings;
  const list = models.data ?? [];
  const current = list.find((model) => model.id === values.model);
  const options = list.filter((model) => model.isSelectable !== false).map((model) => ({ label: model.label, value: model.id }));
  if (!options.some((option) => option.value === values.model)) options.unshift({ label: values.model, value: values.model });
  const efforts = (current?.thinkingOptions ?? [{ id: values.thinking, label: values.thinking }]).map(({ id, label }) => ({ label, value: id }));
  return (
    <SettingsSection title="선택지 제안">
      <SettingsCard>
        <SettingsSelect
          label="모델"
          hint="선택지를 만들 Claude 모델입니다. 대화 중인 세션의 모델과는 별개입니다."
          error={models.isError ? `모델 목록을 읽지 못했습니다: ${models.error.message}` : settings.saveError ? String(settings.saveError) : null}
          value={values.model}
          options={options}
          disabled={saving}
          onValueChange={(model) => {
            const thinking = resolveThinking(list.find((item) => item.id === model), values.thinking) ?? values.thinking;
            void save({ ...values, model, thinking }, revision);
          }}
        />
        {efforts.length > 0 ? (
          <SettingsSelect
            label="effort"
            hint="높을수록 오래 생각하고 토큰을 더 씁니다. 고른 모델이 지원하는 값만 나옵니다."
            value={resolveThinking(current, values.thinking) ?? values.thinking}
            options={efforts}
            disabled={saving}
            onValueChange={(thinking) => void save({ ...values, thinking }, revision)}
          />
        ) : null}
        <SettingsSwitch
          label="답변마다 자동으로 만들기"
          hint="채팅을 보고 있는 동안 답변이 끝나면 바로 만듭니다. 답변마다 토큰을 씁니다. 끄면 「선택지 보기」를 누를 때만 만듭니다."
          value={values.auto}
          disabled={saving}
          onValueChange={(auto) => void save({ ...values, auto }, revision)}
        />
      </SettingsCard>
    </SettingsSection>
  );
}
