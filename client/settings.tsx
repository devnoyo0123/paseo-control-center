import { type PluginSurfaceProps, usePaseo, useSettings } from "@getpaseo/plugin/client";
import { SettingsCard, SettingsSection, SettingsSelect, SettingsSwitch } from "@getpaseo/plugin/client/ui";
import { useQuery } from "@tanstack/react-query";
import { Text } from "react-native";
import { choicePreferences, resolveThinking } from "../shared/choices";
import { MODELS, preferences } from "../shared/contracts";
import { titlePreferences } from "../shared/titles";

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

interface ModelValues {
  model: string;
  thinking: string;
}

/** Claude 모델과, 그 모델이 지원하는 effort 를 고른다. */
function ModelFields(props: { hostId: string; hint: string; values: ModelValues; saving: boolean; saveError: unknown; save(next: ModelValues): void }) {
  const { hostId, hint, values, saving, saveError, save } = props;
  const paseo = usePaseo();
  const models = useQuery({
    queryKey: ["control-center", "claude-models", hostId],
    queryFn: async () => {
      const result = await paseo.providers.listModels("claude");
      if (result.error) throw new Error(result.error);
      return result.models ?? [];
    },
  });
  const list = models.data ?? [];
  const current = list.find((model) => model.id === values.model);
  const options = list.filter((model) => model.isSelectable !== false).map((model) => ({ label: model.label, value: model.id }));
  if (!options.some((option) => option.value === values.model)) options.unshift({ label: values.model, value: values.model });
  const efforts = (current?.thinkingOptions ?? [{ id: values.thinking, label: values.thinking }]).map(({ id, label }) => ({ label, value: id }));
  return (
    <>
      <SettingsSelect
        label="모델"
        hint={hint}
        error={models.isError ? `모델 목록을 읽지 못했습니다: ${models.error.message}` : saveError ? String(saveError) : null}
        value={values.model}
        options={options}
        disabled={saving}
        onValueChange={(model) => save({ model, thinking: resolveThinking(list.find((item) => item.id === model), values.thinking) ?? values.thinking })}
      />
      {efforts.length > 0 ? (
        <SettingsSelect
          label="effort"
          hint="높을수록 오래 생각하고 토큰을 더 씁니다. 고른 모델이 지원하는 값만 나옵니다."
          value={resolveThinking(current, values.thinking) ?? values.thinking}
          options={efforts}
          disabled={saving}
          onValueChange={(thinking) => save({ model: values.model, thinking })}
        />
      ) : null}
    </>
  );
}

export function ChoiceSettings({ theme, host }: PluginSurfaceProps) {
  const settings = useSettings(choicePreferences);
  if (settings.status === "loading") return null;
  if (settings.status !== "ready") {
    return <Text style={{ color: theme.colors.statusDanger }}>설정을 읽지 못했습니다: {String(settings.error)}</Text>;
  }
  const { values, revision, saving, save, saveError } = settings;
  return (
    <SettingsSection title="선택지 제안">
      <SettingsCard>
        <ModelFields
          hostId={host.id}
          hint="선택지를 만들 Claude 모델입니다. 대화 중인 세션의 모델과는 별개입니다."
          values={values}
          saving={saving}
          saveError={saveError}
          save={(next) => void save({ ...values, ...next }, revision)}
        />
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

export function TitleSettings({ theme, host }: PluginSurfaceProps) {
  const settings = useSettings(titlePreferences);
  if (settings.status === "loading") return null;
  if (settings.status !== "ready") {
    return <Text style={{ color: theme.colors.statusDanger }}>설정을 읽지 못했습니다: {String(settings.error)}</Text>;
  }
  const { values, revision, saving, save, saveError } = settings;
  return (
    <SettingsSection title="제목 추천">
      <SettingsCard>
        <ModelFields
          hostId={host.id}
          hint="제목 후보를 만들 Claude 모델입니다. 「제목 추천」을 누를 때만 씁니다."
          values={values}
          saving={saving}
          saveError={saveError}
          save={(next) => void save(next, revision)}
        />
      </SettingsCard>
    </SettingsSection>
  );
}
