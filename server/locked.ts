/** Paseo 0.22.4 의 자체 도구 전부. 새 버전에서 도구가 늘어도 toolPolicy 의 deny 가 한 번 더 막는다. */
const PASEO_TOOLS = `archive_agent archive_workspace cancel_agent capture_terminal create_agent create_heartbeat
create_schedule create_terminal create_workspace delete_heartbeat delete_schedule get_agent_activity get_agent_status
inspect_provider inspect_schedule inspect_workspace kill_agent kill_terminal list_agent_subscriptions list_agents
list_hosts list_models list_pending_permissions list_profiles list_providers list_schedules list_terminals
list_workspace_scripts list_workspaces pause_schedule rename_workspace respond_to_permission resume_schedule
run_schedule_once schedule_logs send_agent_prompt send_terminal_keys set_agent_mode speak start_workspace_script
stop_workspace_script subscribe_agent subscribe_change_request unsubscribe_agent unsubscribe_change_request
update_agent update_schedule update_workspace`.split(/\s+/);

/** 적어 준 플러그인 도구 말고는 파일·명령·Paseo 조작을 모두 막는 Claude 세션 설정. */
export function locked(allowed: readonly string[], denyMessage: string) {
  return {
    options: {
      allowedTools: allowed.map((name) => `mcp__paseo__${name}`),
      disallowedTools: PASEO_TOOLS.map((name) => `mcp__paseo__${name}`),
      extraArgs: {
        tools: "",
        "strict-mcp-config": null,
        "disable-slash-commands": null,
        settings: JSON.stringify({ disableAllHooks: true }),
      },
    },
    toolPolicy: { preapproved: [], unmatched: "deny" as const, denyMessage },
  };
}
