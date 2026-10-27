import {
	createProvider,
	envApiKeyAuth,
	type Model,
	type Provider,
} from "@earendil-works/pi-ai";
import { openAICompletionsApi } from "@earendil-works/pi-ai/api/openai-completions.lazy";

/**
 * Fork-local provider (leevroko, 2026-10-27): RouterAI — an
 * OpenAI-compatible gateway (https://routerai.ru/api/v1) fronting
 * org-prefixed upstream models (z-ai/…, deepseek/…). Not part of pi-ai's
 * builtin catalog, so piModels() registers it beside the builtins. The
 * key rides in ROUTERAI_API_KEY through the same keys seam as every
 * builtin plain-key provider (the AUTH_PROVIDER_KEYS row in
 * core/auth-keys.ts), so the Keys page and the picker federate it
 * identically.
 */

const ROUTERAI_BASE_URL = "https://routerai.ru/api/v1";

const ROUTERAI_MODELS: readonly Model<"openai-completions">[] = [
	{
		id: "z-ai/glm-5.3-flash",
		name: "GLM-5.3 Flash (RouterAI)",
		api: "openai-completions",
		provider: "routerai",
		baseUrl: ROUTERAI_BASE_URL,
		input: ["text", "image"],
		cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
		reasoning: true,
		contextWindow: 1_000_000,
		maxTokens: 65_536,
	},
	{
		id: "deepseek/deepseek-v4.1-flash",
		name: "DeepSeek V4.1 Flash",
		api: "openai-completions",
		provider: "routerai",
		baseUrl: ROUTERAI_BASE_URL,
		input: ["text", "image"],
		cost: { input: 18, output: 72, cacheRead: 0, cacheWrite: 0 },
		reasoning: false,
		contextWindow: 1_000_000,
		maxTokens: 65_536,
	},
];

export function routeraiProvider(): Provider<"openai-completions"> {
	return createProvider({
		id: "routerai",
		name: "RouterAI",
		baseUrl: ROUTERAI_BASE_URL,
		auth: { apiKey: envApiKeyAuth("RouterAI API key", ["ROUTERAI_API_KEY"]) },
		models: ROUTERAI_MODELS,
		api: openAICompletionsApi(),
	});
}
