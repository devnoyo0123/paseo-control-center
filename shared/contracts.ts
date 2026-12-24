import { defineRpc, defineSettings } from "@getpaseo/plugin";
import { z } from "zod";

export const ProposalSchema = z.object({
  id: z.string(),
  agentId: z.string(),
  agentTitle: z.string(),
  workspaceName: z.string(),
  prompt: z.string(),
  reason: z.string(),
  status: z.enum(["pending", "sending", "sent", "rejected", "failed", "expired"]),
  note: z.string().nullable(),
  createdAt: z.string(),
});
export type Proposal = z.infer<typeof ProposalSchema>;

/** Operator 가 답에서 짚은 세션. 화면이 [열기] 카드로 보여 준다. */
export const LinkSchema = z.object({
  agentId: z.string(),
  agentTitle: z.string(),
  workspaceName: z.string(),
  note: z.string(),
});
export type SessionLink = z.infer<typeof LinkSchema>;

export const OperatorStateSchema = z.object({
  links: z.array(LinkSchema),
  agentId: z.string().nullable(),
  model: z.string().nullable(),
  proposals: z.array(ProposalSchema),
});

export const operatorState = defineRpc({
  name: "operator.state",
  input: z.object({}),
  output: OperatorStateSchema,
});
/** fresh 가 true 면 지금 대화를 보관하고 새로 연다. */
export const operatorStart = defineRpc({
  name: "operator.start",
  input: z.object({ fresh: z.boolean() }),
  output: OperatorStateSchema,
});
export const proposalDecide = defineRpc({
  name: "proposal.decide",
  input: z.object({ id: z.string(), approve: z.boolean() }),
  output: OperatorStateSchema,
});

export const MODELS = [
  { value: "claude-sonnet-5-6", label: "Sonnet 5.6" },
  { value: "claude-opus-5-6", label: "Opus 5.6" },
  { value: "claude-haiku-5-5", label: "Haiku 5.5" },
] as const;

export const preferences = defineSettings({
  id: "operator",
  scope: "host",
  version: 1,
  schema: z.object({
    autoReport: z.boolean().default(true),
    model: z.enum(["claude-sonnet-5-6", "claude-opus-5-6", "claude-haiku-5-5"]).default("claude-sonnet-5-6"),
  }),
});
