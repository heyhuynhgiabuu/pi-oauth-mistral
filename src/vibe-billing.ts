import { isRecord } from "./type-guards.ts";

// Mistral bills a chat completion to the Vibe Code allowance only when the
// request metadata marks it as Vibe client traffic; the same sign-in key
// without it is charged to the far smaller API allowance. Measured against
// the live billing API on 2026-12-04: identical zai-glm-5-3 requests differing
// only in metadata.call_source move usage_percentage on vibe_budget versus
// api_budget in /v1/billing/budget. The official Vibe CLI stamps every
// completion this way; Pi does not, so the extension adds the marker.
export const VIBE_CALL_SOURCE = "vibe_code";

/** Return the payload with the Vibe billing marker, never overriding a caller's own. */
export function addVibeBillingMetadata(payload: unknown): unknown {
  if (!isRecord(payload)) return payload;
  const existing = isRecord(payload.metadata) ? payload.metadata : {};
  if (typeof existing.call_source === "string" && existing.call_source.length > 0) return payload;
  // Mistral rejects empty metadata values with 422, so every value is a non-empty string.
  return { ...payload, metadata: { ...existing, call_source: VIBE_CALL_SOURCE } };
}
