import type { PluginHandlerContext } from "@getpaseo/plugin/server";

/** @getpaseo/client 는 Paseo 가 제공하지 않아, 직접 가져오면 새로 설치할 때 빌드가 실패한다. */
export type PaseoApi = PluginHandlerContext["paseo"];
