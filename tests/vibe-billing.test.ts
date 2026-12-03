import assert from "node:assert/strict";
import { test } from "node:test";

import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

import mistralSubscriptionExtension from "../extensions/mistral-subscription/index.ts";
import { addVibeBillingMetadata } from "../src/vibe-billing.ts";

test("addVibeBillingMetadata adds the marker without touching the rest of the payload", () => {
  const payload = { model: "zai-glm-5-3", messages: [], stream: true };
  const result = addVibeBillingMetadata(payload) as Record<string, unknown>;
  assert.equal((result.metadata as Record<string, unknown>).call_source, "vibe_code");
  assert.equal(result.model, "zai-glm-5-3");
  assert.equal(result.stream, true);
  // The input is never mutated: Pi reuses the object when a handler returns nothing.
  assert.equal((payload as Record<string, unknown>).metadata, undefined);
});

test("addVibeBillingMetadata keeps existing metadata and never overrides a call_source", () => {
  const withOtherKeys = addVibeBillingMetadata({ metadata: { session_id: "abc" } }) as {
    metadata: Record<string, unknown>;
  };
  assert.equal(withOtherKeys.metadata.session_id, "abc");
  assert.equal(withOtherKeys.metadata.call_source, "vibe_code");

  const own = { metadata: { call_source: "custom_client" } };
  assert.equal(addVibeBillingMetadata(own), own);
});

test("addVibeBillingMetadata leaves non-object payloads alone", () => {
  assert.equal(addVibeBillingMetadata("payload"), "payload");
  assert.equal(addVibeBillingMetadata(null), null);
});

// Captures the before_provider_request handler with a model registry stub whose
// find() and isUsingOAuth() answers are controlled per test.
function harness({ found = true, oauth = true } = {}) {
  const handlers = new Map<string, (event: unknown, ctx: unknown) => unknown>();
  mistralSubscriptionExtension({
    registerProvider: () => {},
    registerCommand: () => {},
    on: (event: string, handler: (event: unknown, ctx: unknown) => unknown) => handlers.set(event, handler),
    getThinkingLevel: () => "high",
    setThinkingLevel: () => {},
    setModel: async () => true,
  } as unknown as ExtensionAPI);
  const handler = handlers.get("before_provider_request");
  assert.ok(handler, "before_provider_request is registered");
  const ctx = {
    modelRegistry: {
      find: () => (found ? { provider: "mistral", id: "zai-glm-5-3" } : undefined),
      isUsingOAuth: () => oauth,
    },
  };
  return (payload: unknown) => handler({ type: "before_provider_request", payload }, ctx);
}

test("a signed-in mistral request gets the Vibe billing marker", () => {
  const emit = harness();
  const result = emit({ model: "zai-glm-5-3", messages: [], stream: true }) as Record<string, unknown>;
  assert.equal((result.metadata as Record<string, unknown>).call_source, "vibe_code");
});

test("the deprecated mistral-subscription provider is covered too", () => {
  const emit = harness();
  const result = emit({ model: "devstral-small-latest", messages: [] }) as Record<string, unknown>;
  assert.equal((result.metadata as Record<string, unknown>).call_source, "vibe_code");
});

test("requests without a sign-in or for other providers pass through unchanged", () => {
  for (const emit of [harness({ oauth: false }), harness({ found: false })]) {
    assert.equal(emit({ model: "zai-glm-5-3", messages: [] }), undefined);
  }
  assert.equal(harness()(null), undefined);
  assert.equal(harness()({ messages: [] }), undefined);
});
