import type { PaseoApi } from "./server/paseo";
import type { PluginServerContext } from "@getpaseo/plugin/server";
import { ChoiceMaker } from "./server/choices";
import { Links } from "./server/links";
import { createOperator, findOperator } from "./server/operator";
import { Proposals } from "./server/proposals";
import { renameAgent, suggestTitles } from "./server/titles";
import { createTools } from "./server/tools";
import { reportText, Watcher } from "./server/watcher";
import { operatorStart, operatorState, preferences, proposalDecide } from "./shared/contracts";
import { choicePreferences, choicesGet } from "./shared/choices";
import { OPERATOR_ROLE, ROLE_LABEL } from "./shared/fleet";
import { titlePreferences, titlesRename, titlesSuggest } from "./shared/titles";

export default function contribute(server: PluginServerContext) {
  const settings = server.registerSettings(preferences);
  const choiceSettings = server.registerSettings(choicePreferences);
  const titleSettings = server.registerSettings(titlePreferences);
  const choices = new ChoiceMaker(async () => {
    const state = await choiceSettings.read();
    if (state.status !== "ready") throw new Error("선택지 설정을 읽지 못했습니다. 설정 화면을 확인하세요.");
    return state.values;
  });
  const proposals = new Proposals();
  const links = new Links();
  const tools = createTools(proposals, links);

  const readSettings = async () => {
    const state = await settings.read();
    if (state.status !== "ready") throw new Error("Operator 설정을 읽지 못했습니다. 설정 화면을 확인하세요.");
    return state.values;
  };

  const watcher = new Watcher(async (paseo, sessions) => {
    if (!(await readSettings()).autoReport) return;
    const operator = await findOperator(paseo);
    if (!operator) return;
    await paseo.agents.ref(operator.id).send(reportText(sessions), { activeTurnBehavior: "queue" });
  });

  const state = async (paseo: PaseoApi) => {
    const operator = await findOperator(paseo);
    return { agentId: operator?.id ?? null, model: operator?.model ?? null, proposals: proposals.list(), links: links.list() };
  };

  // 시작을 동시에 두 번 눌러도 Operator 는 하나만 만든다.
  let starting: Promise<void> | null = null;
  const start = async (paseo: PaseoApi, fresh: boolean) => {
    const current = await findOperator(paseo);
    if (current && !fresh) return;
    const { model } = await readSettings();
    await createOperator(paseo, model);
    links.clear();
    if (current) await paseo.agents.ref(current.id).archive();
  };

  server.addHook("agent.turn.before", async (_event, { paseo }) => watcher.attach(paseo));
  server.addHook("agent.open.before", async ({ request }) => {
    if (request.labels[ROLE_LABEL] !== OPERATOR_ROLE) return;
    return { ...request, tools: [...request.tools, ...tools] };
  });

  server.handle(operatorState, async (_input, { paseo }) => {
    watcher.attach(paseo);
    return state(paseo);
  });
  server.handle(operatorStart, async ({ fresh }, { paseo }) => {
    starting ??= start(paseo, fresh).finally(() => {
      starting = null;
    });
    await starting;
    return state(paseo);
  });
  server.handle(proposalDecide, async ({ id, approve }, { paseo }) => {
    await proposals.decide(paseo, id, approve);
    return state(paseo);
  });

  server.handle(choicesGet, async ({ agentId, mode }, { paseo }) => choices.get(paseo, agentId, mode));

  server.handle(titlesSuggest, async ({ agentId }, { paseo }) => {
    const settings = await titleSettings.read();
    if (settings.status !== "ready") throw new Error("제목 추천 설정을 읽지 못했습니다. 설정 화면을 확인하세요.");
    return suggestTitles(paseo, settings.values, agentId);
  });
  server.handle(titlesRename, async ({ agentId, title }) => {
    await renameAgent(agentId, title);
    return {};
  });

  return () => watcher.stop();
}
