import { mkdir } from "node:fs/promises";
import { homedir } from "node:os";
import path from "node:path";
import { resolveThinking } from "../shared/choices";
import { ROLE_LABEL } from "../shared/fleet";
import { locked } from "./locked";
import type { PaseoApi } from "./paseo";

const TIMEOUT_MS = 120_000;

export interface ModelConfig {
  model: string;
  thinking: string;
}

/** 도구 없는 숨김 Claude 세션에 한 번 묻고, 답을 받으면 그 세션을 보관한다. */
export async function ask(
  paseo: PaseoApi,
  { model, thinking }: ModelConfig,
  job: { role: string; title: string; systemPrompt: string; prompt: string },
): Promise<string> {
  const { models } = await paseo.providers.listModels("claude");
  const thinkingOptionId = resolveThinking(models?.find((item) => item.id === model), thinking);
  const cwd = path.join(homedir(), ".paseo-control-center", job.role);
  await mkdir(cwd, { recursive: true, mode: 0o700 });
  const agent = await paseo.agents.create({
    cwd,
    title: job.title,
    background: true,
    labels: { [ROLE_LABEL]: job.role },
    prompt: job.prompt,
    config: {
      provider: `claude/${model}`,
      modeId: "default",
      ...(thinkingOptionId ? { thinkingOptionId } : {}),
      systemPrompt: job.systemPrompt,
      ...locked([], `${job.title}은 도구를 쓸 수 없습니다.`),
    },
  });
  try {
    const result = await agent.waitForFinish(TIMEOUT_MS);
    if (result.status === "timeout") throw new Error("2분 안에 끝나지 않았습니다");
    if (result.status !== "idle" || !result.lastMessage) throw new Error(result.error ?? "모델이 답하지 않았습니다");
    return result.lastMessage;
  } finally {
    await agent.archive().catch((error: unknown) => console.error(`${job.title} 세션을 보관하지 못했습니다:`, error));
  }
}
