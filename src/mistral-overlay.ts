import type { Api, Model } from "@earendil-works/pi-ai";

import { LARGE_4_THINKING_LEVEL_MAP, MISTRAL_BASE_URL, MISTRAL_PROVIDER_ID, MODELS } from "./models.ts";

// In Pi 1.5.0's catalog, but a subscription key cannot call them: Mistral
// answers "Invalid model", or 403 for the Labs model (checked 2026-10-31).
// Six of these no longer appear in the 1.5.0 catalog at all. They stay listed
// so the hide list still holds if a host's catalog reintroduces them; a stale
// entry is harmless because the filter only matches ids that are present.
const UNAVAILABLE_MODELS = new Set([
  "devstral-medium-2507",
  "devstral-small-2505",
  "devstral-small-2507",
  "labs-leanstral-1-5-1",
  "mistral-large-2411",
  "mistral-large-4-0-8",
  "mistral-nemo",
  "pixtral-large-latest",
  // GA since 2026-12-02, but a Vibe-scoped key gets 403 api_key_scope_not_allowed
  // for it while the same key calls zai-glm-5-3 (checked 2026-12-03).
  "zai-glm-5-4",
]);

// Kept as a safety net for hosts whose catalog omits them. On Pi 1.5.0 every
// entry below is already in the built-in catalog, so this adds nothing there.
const ALWAYS_OFFERED_MODELS = new Set(["mistral-large-4", "zai-glm-5-3", "zai-glm-5-3-flash"]);

const GLM_5_2_THINKING_LEVEL_MAP = {
  off: "none",
  minimal: "minimal",
  low: "low",
  medium: "medium",
  high: "high",
  xhigh: "xhigh",
  max: "max",
} as const;

const DEEPSEEK_THINKING_LEVEL_MAP = {
  off: "none",
  minimal: null,
  low: "low",
  medium: null,
  high: "high",
  xhigh: "xhigh",
  max: "max",
} as const;

// Stops a runaway turn: Large 4 once spent 32,768 tokens on one empty tool call,
// and Pi's limit of 262,144 would have let that run eight times as long.
const LARGE_4_MAX_TOKENS = 32_768;

function missingModels(models: Model<Api>[]): Model<Api>[] {
  const known = new Set(models.map((model) => model.id));
  const baseUrl = models[0]?.baseUrl ?? MISTRAL_BASE_URL;
  return MODELS.filter(
    (model) => ALWAYS_OFFERED_MODELS.has(model.id) && !known.has(model.id) && !UNAVAILABLE_MODELS.has(model.id),
  ).map((model) => ({ ...model, provider: MISTRAL_PROVIDER_ID, baseUrl }) as Model<Api>);
}

function adjusted(model: Model<Api>): Model<Api> {
  switch (model.id) {
    case "glm-5-2":
    case "zai-glm-5-2":
      return { ...model, thinkingLevelMap: GLM_5_2_THINKING_LEVEL_MAP };
    case "deepseek-v4-1-flash-1017":
      return { ...model, input: ["text", "image"], thinkingLevelMap: DEEPSEEK_THINKING_LEVEL_MAP };
    case "mistral-large-4":
      return {
        ...model,
        maxTokens: Math.min(model.maxTokens, LARGE_4_MAX_TOKENS),
        thinkingLevelMap: LARGE_4_THINKING_LEVEL_MAP,
      };
    default:
      return model;
  }
}

// Pi applies this only while a browser sign-in is active, so API-key use of the
// built-in provider stays exactly as Pi ships it.
export function subscriptionModels(models: Model<Api>[]): Model<Api>[] {
  const available = models.filter((model) => !UNAVAILABLE_MODELS.has(model.id));
  return [...available, ...missingModels(available)].map(adjusted);
}
