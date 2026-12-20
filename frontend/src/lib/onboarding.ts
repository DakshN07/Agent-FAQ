// Landing-page onboarding payload persistence.
//
// The 5-step wizard collects context (what they're building, org name, the
// channels they care about, expected volume, AI goals). It is stored before
// account creation so the register page can prefill it, the backend can store
// it on the first workspace, and the Integrations page can highlight the
// channels the user picked without asking them again.

export type OnboardingPayload = {
  buildingType: string;
  orgName: string;
  channels: string[];
  expectedMessages: string;
  aiGoals: string[];
};

export const ONBOARDING_KEY = "agent_faq_onboarding";

const CHANNEL_TO_PLATFORM: Record<string, "discord" | "slack" | "telegram"> = {
  Discord: "discord",
  Slack: "slack",
  Telegram: "telegram",
};

export function emptyOnboarding(): OnboardingPayload {
  return {
    buildingType: "",
    orgName: "",
    channels: [],
    expectedMessages: "",
    aiGoals: [],
  };
}

/** Read the saved onboarding payload, or null when absent/corrupt. */
export function readOnboarding(): OnboardingPayload | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(ONBOARDING_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    return {
      buildingType: typeof parsed.buildingType === "string" ? parsed.buildingType : "",
      orgName: typeof parsed.orgName === "string" ? parsed.orgName : "",
      channels: Array.isArray(parsed.channels)
        ? parsed.channels.filter((c: unknown): c is string => typeof c === "string")
        : [],
      expectedMessages:
        typeof parsed.expectedMessages === "string" ? parsed.expectedMessages : "",
      aiGoals: Array.isArray(parsed.aiGoals)
        ? parsed.aiGoals.filter((g: unknown): g is string => typeof g === "string")
        : [],
    };
  } catch {
    return null;
  }
}

/** Persist the full onboarding payload and keep the legacy keys in sync. */
export function saveOnboarding(data: OnboardingPayload): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(ONBOARDING_KEY, JSON.stringify(data));
    localStorage.setItem("onboarding_orgName", data.orgName);
    localStorage.setItem("onboarding_channels", JSON.stringify(data.channels));
  } catch {
    // Storage can be unavailable (private mode/quota) — the backend still
    // receives the payload from the register form in the same tab.
  }
}

export function channelLabelToPlatform(label: string): "discord" | "slack" | "telegram" | null {
  return CHANNEL_TO_PLATFORM[label] || CHANNEL_TO_PLATFORM[label?.trim?.()] || null;
}

export function onboardingPlatforms(data: OnboardingPayload | null): Array<"discord" | "slack" | "telegram"> {
  if (!data) return [];
  const seen = new Set<string>();
  const out: Array<"discord" | "slack" | "telegram"> = [];
  for (const label of data.channels) {
    const platform = channelLabelToPlatform(label);
    if (platform && !seen.has(platform)) {
      seen.add(platform);
      out.push(platform);
    }
  }
  return out;
}
