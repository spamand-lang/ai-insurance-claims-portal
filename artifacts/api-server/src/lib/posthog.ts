import { PostHog } from "posthog-node";
import { createHash } from "crypto";
import { logger } from "./logger";

let client: PostHog | null = null;

const POSTHOG_API_KEY = process.env.POSTHOG_API_KEY;
const POSTHOG_HOST = process.env.POSTHOG_HOST || "https://app.posthog.com";

if (POSTHOG_API_KEY) {
  client = new PostHog(POSTHOG_API_KEY, {
    host: POSTHOG_HOST,
    flushAt: 1,
    flushInterval: 0,
  });
  logger.info("PostHog initialized");
} else {
  logger.info("PostHog not configured (POSTHOG_API_KEY not set) — events will be skipped");
}

export function anonymizeUserId(role: string): string {
  return createHash("sha256").update(role).digest("hex").slice(0, 16);
}

export function trackEvent(
  role: "AGENT" | "ADJUSTER" | "SYSTEM",
  eventName: string,
  properties: Record<string, unknown> = {},
): void {
  if (!client) return;
  const distinctId = anonymizeUserId(role);
  try {
    client.capture({
      distinctId,
      event: eventName,
      properties: {
        ...properties,
        actor_type: role,
      },
    });
  } catch (err) {
    logger.warn({ err }, "Failed to track PostHog event");
  }
}

export async function shutdownPostHog(): Promise<void> {
  if (client) {
    await client.shutdown();
  }
}
