"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  MessageSquare,
  MessageCircle,
  Code2,
  Loader2,
  Copy,
  Check,
  AlertCircle,
  Download,
  Link2,
  RefreshCw,
  SlidersHorizontal,
} from "lucide-react";
import { api, type IntegrationState, type OAuthPlatformStatus } from "@/lib/api";
import { readOnboarding, onboardingPlatforms } from "@/lib/onboarding";
import ConnectButton from "@/components/ConnectButton";
import TelegramConnectDialog from "@/components/TelegramConnectDialog";
import ImportFaqsDialog from "@/components/ImportFaqsDialog";
import ChannelPickerDialog from "@/components/ChannelPickerDialog";
import ChannelSetupGuide from "@/components/ChannelSetupGuide";
import { useActiveEvent } from "@/components/dashboard/DashboardShell";
import {
  DashboardPage,
  PageHeader,
  LoadingState,
  NoEventState,
} from "@/components/dashboard/PageChrome";
import { SpotlightCard } from "@/components/ui/MotionPrimitives";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { cn } from "@/lib/utils";

/** Platforms whose message history we can actually read (see services/faqImport.js). */
const IMPORTABLE = new Set(["discord"]);

/**
 * Only Discord and Telegram are live right now. Slack and the web widget are
 * shown as "Coming soon" — their backend adapters stay in the repo for when
 * they are enabled.
 */
const CHANNEL_PLATFORMS = [
  {
    name: "Discord",
    platform: "discord" as const,
    description: "Answer questions in your Discord server.",
    setupHint: "You'll pick the server and approve the permissions Discord shows you.",
    icon: MessageCircle,
    color: "#5865F2",
    live: true,
  },
  {
    name: "Telegram",
    platform: "telegram" as const,
    description: "Answer questions from your Telegram bot.",
    setupHint: "Token from @BotFather. For groups, turn off privacy mode in @BotFather and re-add the bot so it can read questions.",
    icon: MessageCircle,
    color: "#26A5E4",
    live: true,
  },
  {
    name: "Slack",
    platform: "slack" as const,
    description: "Answer questions in your Slack workspace.",
    setupHint: "Coming soon — Slack will connect with one click.",
    icon: MessageSquare,
    color: "#E01E5A",
    live: false,
  },
];

type Props = {
  /** `?connected=<platform>` from the OAuth return redirect, or "none". */
  connectedParam: string | null;
  /** `?reason=<code>` when the connection did not succeed. */
  reasonParam: string | null;
  /** `?platform=<platform>` — which platform the attempt was for. */
  platformParam: string | null;
  /** `?setup=1` — first visit right after account/workspace creation. */
  setupParam?: string | null;
};

export default function IntegrationsView({
  connectedParam,
  reasonParam,
  platformParam,
  setupParam,
}: Props) {
  const { eventId, ready, events } = useActiveEvent();
  const [status, setStatus] = useState<Record<string, IntegrationState> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [redirecting, setRedirecting] = useState<string | null>(null);
  const [telegramOpen, setTelegramOpen] = useState(false);
  const [importingFrom, setImportingFrom] = useState<"discord" | "slack" | null>(null);
  const [channelPicker, setChannelPicker] = useState<{
    platform: "discord";
    name: string;
  } | null>(null);
  const [copiedSetup, setCopiedSetup] = useState<string | null>(null);
  const [oauthStatus, setOauthStatus] = useState<Record<string, OAuthPlatformStatus | null>>({});
  const [setupChannels, setSetupChannels] = useState<string[]>([]);

  const activeEvent = events.find((e: any) => e._id === eventId);

  // Channels picked during the landing wizard (kept in localStorage until the
  // user has connected them) are highlighted and shown first.
  useEffect(() => {
    setSetupChannels(onboardingPlatforms(readOnboarding()));
  }, []);

  // Ask the backend whether Discord OAuth is configured on this server, so an
  // unconfigured deployment shows exact setup instructions instead of a
  // dead-end error when Connect is clicked. (Telegram needs no server credentials.)
  useEffect(() => {
    if (!ready) return;
    let cancelled = false;
    api
      .getOAuthStatus("discord")
      .then((discord) => {
        if (!cancelled) setOauthStatus({ discord });
      })
      .catch(() => {
        // Non-fatal: the card falls back to the normal Connect button.
      });
    return () => {
      cancelled = true;
    };
  }, [ready]);

  const orderedPlatforms = useMemo(() => {
    const rank = (platform: string) => {
      const idx = setupChannels.indexOf(platform);
      return idx === -1 ? Number.MAX_SAFE_INTEGER : idx;
    };
    // Live channels first (onboarding picks highlighted), coming-soon last.
    return [...CHANNEL_PLATFORMS].sort((a, b) => {
      if (a.live !== b.live) return a.live ? -1 : 1;
      return rank(a.platform) - rank(b.platform);
    });
  }, [setupChannels]);

  const copySetupValue = async (value: string, key: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedSetup(key);
      window.setTimeout(() => setCopiedSetup(null), 1600);
    } catch {
      /* clipboard unavailable */
    }
  };

  const refresh = useCallback(async () => {
    if (!eventId) {
      setLoading(false);
      return;
    }
    try {
      setStatus(await api.getIntegrationStatus(eventId));
      setError(null);
    } catch (e: any) {
      setError(e?.message || "Could not load your connections. Make sure you have an event selected.");
    } finally {
      setLoading(false);
    }
  }, [eventId]);

  useEffect(() => {
    if (!ready) return;
    if (!eventId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    refresh();
  }, [ready, eventId, refresh]);

  /** A banner describing the outcome of the last OAuth round-trip. */
  const banner = useMemo(() => {
    if (!connectedParam) return null;
    if (connectedParam === "none") {
      return {
        tone: "error" as const,
        text: reasonParam === "declined" ? "You cancelled the connection." : "The connection didn't complete.",
      };
    }
    const app = CHANNEL_PLATFORMS.find((p) => p.live && p.platform === connectedParam);
    if (!app) return null;
    return { tone: "success" as const, text: `${app.name} is connected.` };
  }, [connectedParam, reasonParam]);

  /**
   * Pass the failure reason only to the card it belongs to. Without the
   * `platform` query param we can't tell which one, so the banner carries the
   * message on its own rather than stamping it on every card.
   */
  const reasonFor = (platform: string) =>
    connectedParam === "none" && reasonParam && platformParam === platform ? reasonParam : null;

  const handleConnect = async (platform: "discord" | "slack" | "telegram") => {
    if (!eventId) {
      setError("Select or create an event before connecting a channel.");
      return;
    }
    if (platform === "slack") return; // coming soon
    if (platform === "telegram") {
      setTelegramOpen(true);
      return;
    }
    setError(null);
    setRedirecting(platform);
    try {
      const { authorizeUrl } = await api.beginOAuthConnect(platform, eventId);
      // Full navigation in this tab: the provider consent screen is a
      // different origin, so we must not open a popup/new tab. Using
      // location.assign on the same window returns here through history when
      // the OAuth callback redirects back.
      window.location.assign(authorizeUrl);
    } catch (err: any) {
      setError(err?.message || "Could not start the connection.");
      setRedirecting(null);
    }
  };

  if (!ready) {
    return (
      <DashboardPage className="max-w-5xl">
        <LoadingState label="Loading integrations…" />
      </DashboardPage>
    );
  }

  const connectedCount = CHANNEL_PLATFORMS.filter((p) => status?.[p.platform]?.connected).length;

  return (
    <DashboardPage className="max-w-5xl">
      <PageHeader
        eyebrow="System · channels"
        title="Integrations"
        description="Connect Discord or Telegram and your FAQs start answering there. Slack and the web widget are coming soon; every reply goes back to the same app and channel."
        actions={
          <>
            {connectedCount > 0 && (
              <StatusBadge tone="success" dot>
                {connectedCount} connected
              </StatusBadge>
            )}
            <button
              type="button"
              onClick={() => {
                setLoading(true);
                refresh();
              }}
              disabled={!eventId || loading}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-white/[0.03] px-3 py-1.5 text-xs text-zinc-300 transition-colors hover:border-white/20 hover:text-white disabled:opacity-40"
            >
              <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} strokeWidth={1.5} />
              Refresh
            </button>
          </>
        }
      />

      <div className="mb-5 flex flex-wrap items-center gap-2 rounded-xl border border-white/[0.06] bg-white/[0.015] px-3.5 py-2.5">
        <Link2 className="h-3.5 w-3.5 text-zinc-500" strokeWidth={1.5} />
        <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-zinc-500">
          Active event
        </span>
        {eventId ? (
          <>
            <span className="text-xs font-medium text-zinc-200">
              {activeEvent?.name || `Event ${eventId.slice(-6)}`}
            </span>
            <span className="hidden truncate font-mono text-[10px] text-zinc-600 sm:inline">
              {eventId}
            </span>
          </>
        ) : (
          <span className="text-xs text-zinc-500">No event selected</span>
        )}
      </div>

      {banner && (
        <div
          className={cn(
            "mb-4 flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs",
            banner.tone === "success"
              ? "border-emerald-500/25 bg-emerald-500/[0.07] text-emerald-300"
              : "border-rose-500/25 bg-rose-500/[0.07] text-rose-200"
          )}
        >
          {banner.tone === "success" ? (
            <Check className="h-4 w-4 shrink-0" strokeWidth={2} />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0" strokeWidth={1.5} />
          )}
          {banner.text}
        </div>
      )}

      {setupParam === "1" && !connectedParam && (
        <div className="mb-4 flex items-center gap-2 rounded-xl border border-indigo-500/25 bg-indigo-500/[0.07] px-3.5 py-2.5 text-xs text-indigo-200">
          <Check className="h-4 w-4 shrink-0" strokeWidth={2} />
          Workspace created. Connect a channel below
          {setupChannels.length > 0
            ? " — the ones you picked during setup are listed first."
            : " whenever you're ready."}
        </div>
      )}

      {error && (
        <div className="mb-4 flex items-start gap-2 rounded-xl border border-rose-500/25 bg-rose-500/[0.07] px-3.5 py-2.5 text-xs text-rose-200">
          <AlertCircle className="mt-px h-3.5 w-3.5 shrink-0" strokeWidth={1.5} />
          <span>{error}</span>
        </div>
      )}

      {!eventId ? (
        <NoEventState />
      ) : (
        <>
          <div className="grid gap-4">
            {orderedPlatforms.map((app, index) => {
              const live = app.live;
              const connected = live && !!status?.[app.platform]?.connected;
              const platformReason = live ? reasonFor(app.platform) : null;
              const chosenInSetup = live && setupChannels.includes(app.platform);
              const platformConfig = oauthStatus[app.platform];
              const needsServerSetup =
                live && app.platform !== "telegram" && platformConfig?.configured === false;
              return (
                <motion.div
                  key={app.platform}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: index * 0.05, duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
                >
                  <SpotlightCard
                    className={cn(
                      "relative overflow-hidden p-5 sm:p-6",
                      !live && "opacity-75"
                    )}
                    interactive={false}
                  >
                    <span
                      className="pointer-events-none absolute inset-y-0 left-0 w-[2px] opacity-70"
                      style={{ background: `linear-gradient(180deg, transparent, ${app.color}, transparent)` }}
                    />
                    <div className="flex flex-wrap items-center justify-between gap-5">
                      <div className="flex min-w-0 items-start gap-4">
                        <div
                          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border"
                          style={{
                            backgroundColor: `${app.color}1a`,
                            borderColor: `${app.color}33`,
                            color: app.color,
                          }}
                        >
                          <app.icon className="h-5 w-5" strokeWidth={1.5} />
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-[15px] font-semibold tracking-[-0.02em] text-white">
                              {app.name}
                            </h3>
                            {!live ? (
                              <StatusBadge tone="info" mono>
                                Coming soon
                              </StatusBadge>
                            ) : (
                              !loading &&
                              (connected ? (
                                <StatusBadge tone="success" dot>
                                  Connected
                                </StatusBadge>
                              ) : (
                                <StatusBadge tone="neutral" mono>
                                  Not connected
                                </StatusBadge>
                              ))
                            )}
                            {chosenInSetup && (
                              <StatusBadge tone="info" mono>
                                Chosen in setup
                              </StatusBadge>
                            )}
                          </div>
                          <p className="mt-1 text-[13px] leading-relaxed text-zinc-400">
                            {app.description}
                          </p>
                          {/* Show what the connection actually involves, so the click
                              isn't a mystery redirect. */}
                          <p className="mt-1 text-[11px] leading-relaxed text-zinc-600">
                            {app.setupHint}
                          </p>
                          {!needsServerSetup &&
                            app.platform === "discord" &&
                            platformConfig?.callbackUrl && (
                              <div className="mt-2 flex max-w-xl items-center gap-1.5">
                                <span className="shrink-0 text-[10px] text-zinc-600">
                                  Redirect URL:
                                </span>
                                <code className="min-w-0 flex-1 overflow-x-auto whitespace-nowrap rounded-md border border-white/[0.06] bg-black/25 px-2 py-0.5 font-mono text-[10px] text-zinc-500">
                                  {platformConfig.callbackUrl}
                                </code>
                                <button
                                  type="button"
                                  onClick={() =>
                                    copySetupValue(
                                      platformConfig.callbackUrl as string,
                                      `${app.platform}:callback`
                                    )
                                  }
                                  className="inline-flex shrink-0 items-center gap-1 rounded-md border border-white/[0.06] bg-white/[0.03] px-1.5 py-0.5 text-[10px] text-zinc-400 transition-colors hover:bg-white/[0.07] hover:text-zinc-200"
                                  title="Copy the exact URL to add under Discord Developer Portal → OAuth2 → Redirects"
                                >
                                  {copiedSetup === `${app.platform}:callback` ? (
                                    <Check className="h-3 w-3" strokeWidth={2} />
                                  ) : (
                                    <Copy className="h-3 w-3" strokeWidth={1.5} />
                                  )}
                                  {copiedSetup === `${app.platform}:callback` ? "Copied" : "Copy"}
                                </button>
                              </div>
                            )}
                          {status?.[app.platform]?.label && (
                            <p className="mt-2 truncate font-mono text-[10px] text-zinc-500">
                              {status[app.platform].label}
                            </p>
                          )}
                          {connected &&
                            app.platform === "telegram" &&
                            status?.[app.platform]?.privacyModeEnabled && (
                              <div className="mt-3 max-w-2xl rounded-xl border border-amber-500/25 bg-amber-500/[0.06] px-3 py-2.5 text-[11px] leading-relaxed text-amber-100/80">
                                <span className="font-medium text-amber-200">
                                  Telegram privacy mode is ON.
                                </span>{" "}
                                In groups, Telegram won&apos;t deliver normal questions or inline @mentions to the
                                bot. Open @BotFather → /setprivacy → choose this bot → Disable, then remove and
                                re-add the bot to your group (or make it a group admin — admin bots receive every
                                message). Already changed it? Click the reconnect icon above to re-check.
                              </div>
                            )}
                          {platformReason && (
                            <p className="mt-2 text-[11px] text-rose-300">
                              {platformReason === "declined"
                                ? "Connection was cancelled."
                                : platformReason}
                            </p>
                          )}
                          {needsServerSetup && platformConfig && (
                            <div className="mt-3 rounded-xl border border-amber-500/25 bg-amber-500/[0.05] p-3 text-[11px] leading-relaxed text-amber-100/80">
                              <div className="font-medium text-amber-200">Server setup needed</div>
                              <p className="mt-1">
                                Add{" "}
                                <code className="rounded bg-black/30 px-1 py-0.5 font-mono text-[10px] text-amber-100">
                                  {platformConfig.envNames?.join(", ") || "the provider credentials"}
                                </code>{" "}
                                to the backend environment, then register this redirect URL in the{" "}
                                {app.name} app:
                              </p>
                              {platformConfig.callbackUrl && (
                                <div className="mt-2 flex items-center gap-1.5">
                                  <code className="min-w-0 flex-1 overflow-x-auto whitespace-nowrap rounded-lg border border-white/[0.08] bg-black/30 px-2 py-1 font-mono text-[10px] text-amber-100">
                                    {platformConfig.callbackUrl}
                                  </code>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      copySetupValue(
                                        platformConfig.callbackUrl as string,
                                        `${app.platform}:callback`
                                      )
                                    }
                                    className="inline-flex shrink-0 items-center gap-1 rounded-md border border-white/[0.08] bg-white/[0.03] px-2 py-1 text-[10px] text-amber-100 transition-colors hover:bg-white/[0.07]"
                                  >
                                    {copiedSetup === `${app.platform}:callback` ? (
                                      <Check className="h-3 w-3" strokeWidth={2} />
                                    ) : (
                                      <Copy className="h-3 w-3" strokeWidth={1.5} />
                                    )}
                                    {copiedSetup === `${app.platform}:callback` ? "Copied" : "Copy"}
                                  </button>
                                </div>
                              )}
                            </div>
                          )}
                          {(app.platform === "discord" || app.platform === "telegram") && (
                            <ChannelSetupGuide platform={app.platform} />
                          )}
                        </div>
                      </div>

                      {loading ? (
                        <Loader2 className="h-5 w-5 shrink-0 animate-spin text-zinc-500" strokeWidth={1.5} />
                      ) : !live ? (
                        <span className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-white/[0.08] bg-white/[0.03] px-4 py-2 text-sm font-medium text-zinc-400">
                          Coming soon
                        </span>
                      ) : (
                        <div className="relative shrink-0">
                          <div className="flex flex-wrap items-center gap-2">
                            {/* Once connected, choose which channel(s) the bot
                                answers in. Empty selection = all channels. */}
                            {connected && IMPORTABLE.has(app.platform) && (
                              <button
                                type="button"
                                onClick={() =>
                                  setChannelPicker({
                                    platform: "discord",
                                    name: app.name,
                                  })
                                }
                                className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-white/[0.03] px-3 py-2 text-xs font-medium text-zinc-300 transition-colors hover:border-white/20 hover:text-white"
                                title={`Choose which ${app.name} channels the bot answers in`}
                              >
                                <SlidersHorizontal className="h-3.5 w-3.5" strokeWidth={1.5} />
                                {status?.[app.platform]?.channels?.length
                                  ? `Channels (${status[app.platform].channels!.length})`
                                  : "All channels"}
                              </button>
                            )}
                            {/* Once connected, offer to pull in answers they've already
                                written down in that channel. */}
                            {connected && IMPORTABLE.has(app.platform) && (
                              <button
                                type="button"
                                onClick={() => setImportingFrom("discord")}
                                className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-white/[0.03] px-3 py-2 text-xs font-medium text-zinc-300 transition-colors hover:border-white/20 hover:text-white"
                                title={`Import existing questions from ${app.name}`}
                              >
                                <Download className="h-3.5 w-3.5" strokeWidth={1.5} />
                                Import FAQs
                              </button>
                            )}
                            {needsServerSetup ? (
                              <span className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/25 bg-amber-500/10 px-4 py-2 text-sm font-medium text-amber-300">
                                Setup required
                              </span>
                            ) : (
                              <ConnectButton
                                platform={app.platform}
                                eventId={eventId}
                                state={status?.[app.platform]}
                                redirectReason={platformReason}
                                connecting={redirecting === app.platform}
                                onConnect={() => handleConnect(app.platform)}
                                onRefresh={refresh}
                              />
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  </SpotlightCard>
                </motion.div>
              );
            })}
          </div>

          {/* Web widget — coming soon. */}
          <SpotlightCard className="mt-4 p-5 opacity-75 sm:p-6" interactive={false}>
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex min-w-0 items-start gap-4">
                <div
                  className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border"
                  style={{
                    backgroundColor: "#10B9811a",
                    borderColor: "#10B98133",
                    color: "#10B981",
                  }}
                >
                  <Code2 className="h-5 w-5" strokeWidth={1.5} />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-[15px] font-semibold tracking-[-0.02em] text-white">
                      Web Widget
                    </h3>
                    <StatusBadge tone="info" mono>
                      Coming soon
                    </StatusBadge>
                  </div>
                  <p className="mt-1 text-[13px] leading-relaxed text-zinc-400">
                    Embeddable web chat widget — coming soon. Discord and Telegram are live today.
                  </p>
                </div>
              </div>
              <span className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-white/[0.08] bg-white/[0.03] px-4 py-2 text-sm font-medium text-zinc-400">
                Coming soon
              </span>
            </div>
          </SpotlightCard>
        </>
      )}

      {telegramOpen && eventId && (
        <TelegramConnectDialog
          eventId={eventId}
          onClose={() => setTelegramOpen(false)}
          onConnected={() => {
            setTelegramOpen(false);
            refresh();
          }}
        />
      )}

      {importingFrom && eventId && (
        <ImportFaqsDialog
          eventId={eventId}
          platform={importingFrom}
          platformName={importingFrom === "discord" ? "Discord" : "Slack"}
          onClose={() => setImportingFrom(null)}
          onImported={refresh}
        />
      )}

      {channelPicker && eventId && (
        <ChannelPickerDialog
          eventId={eventId}
          platform={channelPicker.platform}
          platformName={channelPicker.name}
          onClose={() => setChannelPicker(null)}
          onSaved={() => {
            setChannelPicker(null);
            refresh();
          }}
        />
      )}
    </DashboardPage>
  );
}
