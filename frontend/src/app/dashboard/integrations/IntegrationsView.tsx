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
  ExternalLink,
  Download,
  Link2,
  RefreshCw,
  Plug,
} from "lucide-react";
import { api, type IntegrationState } from "@/lib/api";
import ConnectButton from "@/components/ConnectButton";
import TelegramConnectDialog from "@/components/TelegramConnectDialog";
import ImportFaqsDialog from "@/components/ImportFaqsDialog";
import { useActiveEvent } from "@/components/dashboard/DashboardShell";
import {
  DashboardPage,
  PageHeader,
  LoadingState,
  NoEventState,
  SectionLabel,
} from "@/components/dashboard/PageChrome";
import { SpotlightCard } from "@/components/ui/MotionPrimitives";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { cn } from "@/lib/utils";

// Backend base URL — must match the deployed API (set NEXT_PUBLIC_API_URL in the
// frontend deployment). The widget script snippet has to point at the API origin.
const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

/** Platforms whose message history we can actually read (see services/faqImport.js). */
const IMPORTABLE = new Set(["discord", "slack"]);

const CHANNEL_PLATFORMS = [
  {
    name: "Discord",
    platform: "discord" as const,
    description: "Answer questions in your Discord server.",
    setupHint: "You'll pick the server and approve the permissions Discord shows you.",
    icon: MessageCircle,
    color: "#5865F2",
  },
  {
    name: "Slack",
    platform: "slack" as const,
    description: "Answer questions in your Slack workspace.",
    setupHint: "You'll pick the workspace and approve the scopes Slack shows you.",
    icon: MessageSquare,
    color: "#E01E5A",
  },
  {
    name: "Telegram",
    platform: "telegram" as const,
    description: "Answer questions from your Telegram bot.",
    setupHint: "Telegram connects with a bot token from @BotFather.",
    icon: MessageCircle,
    color: "#26A5E4",
  },
];

type Props = {
  /** `?connected=<platform>` from the OAuth return redirect, or "none". */
  connectedParam: string | null;
  /** `?reason=<code>` when the connection did not succeed. */
  reasonParam: string | null;
  /** `?platform=<platform>` — which platform the attempt was for. */
  platformParam: string | null;
};

export default function IntegrationsView({ connectedParam, reasonParam, platformParam }: Props) {
  const { eventId, ready, events } = useActiveEvent();
  const [status, setStatus] = useState<Record<string, IntegrationState> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [redirecting, setRedirecting] = useState<string | null>(null);
  const [telegramOpen, setTelegramOpen] = useState(false);
  const [importingFrom, setImportingFrom] = useState<"discord" | "slack" | null>(null);
  const [copied, setCopied] = useState(false);

  const activeEvent = events.find((e: any) => e._id === eventId);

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
    if (!CHANNEL_PLATFORMS.some((p) => p.platform === connectedParam)) return null;
    const name = CHANNEL_PLATFORMS.find((p) => p.platform === connectedParam)!.name;
    return { tone: "success" as const, text: `${name} is connected.` };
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
    if (platform === "telegram") {
      setTelegramOpen(true);
      return;
    }
    setError(null);
    setRedirecting(platform);
    try {
      const { authorizeUrl } = await api.beginOAuthConnect(platform, eventId);
      // Full navigation: the provider consent screen is a different origin.
      // assign() rather than assigning .href, which React's lint rules treat as
      // mutating a global.
      window.location.assign(authorizeUrl);
    } catch (err: any) {
      setError(err?.message || "Could not start the connection.");
      setRedirecting(null);
    }
  };

  const widgetSnippet = eventId
    ? `<script src="${API_BASE_URL}/api/widget/script.js" data-event-id="${eventId}"></script>`
    : null;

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
        description="Connect a channel and your FAQs start answering questions there. Every message flows through the same LangGraph pipeline and knowledge base."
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
            {CHANNEL_PLATFORMS.map((app, index) => {
              const connected = !!status?.[app.platform]?.connected;
              const platformReason = reasonFor(app.platform);
              return (
                <motion.div
                  key={app.platform}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: index * 0.05, duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
                >
                  <SpotlightCard className="relative overflow-hidden p-5 sm:p-6" interactive={false}>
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
                            {!loading &&
                              (connected ? (
                                <StatusBadge tone="success" dot>
                                  Connected
                                </StatusBadge>
                              ) : (
                                <StatusBadge tone="neutral" mono>
                                  Not connected
                                </StatusBadge>
                              ))}
                          </div>
                          <p className="mt-1 text-[13px] leading-relaxed text-zinc-400">
                            {app.description}
                          </p>
                          {/* Show what the connection actually involves, so the click
                              isn't a mystery redirect. */}
                          <p className="mt-1 text-[11px] leading-relaxed text-zinc-600">
                            {app.setupHint}
                          </p>
                          {status?.[app.platform]?.label && (
                            <p className="mt-2 truncate font-mono text-[10px] text-zinc-500">
                              {status[app.platform].label}
                            </p>
                          )}
                          {platformReason && (
                            <p className="mt-2 text-[11px] text-rose-300">
                              {platformReason === "declined"
                                ? "Connection was cancelled."
                                : platformReason}
                            </p>
                          )}
                        </div>
                      </div>

                      {loading ? (
                        <Loader2 className="h-5 w-5 shrink-0 animate-spin text-zinc-500" strokeWidth={1.5} />
                      ) : (
                        <div className="relative shrink-0">
                          {/* Overlay spinner while the full-page redirect is in flight. */}
                          {redirecting === app.platform && (
                            <div className="absolute inset-0 z-10 flex items-center justify-center rounded-full bg-[#0b0c10]/80">
                              <Loader2 className="h-4 w-4 animate-spin text-zinc-300" strokeWidth={1.5} />
                            </div>
                          )}
                          <div className="flex flex-wrap items-center gap-2">
                            {/* Once connected, offer to pull in answers they've already
                                written down in that channel. */}
                            {connected && IMPORTABLE.has(app.platform) && (
                              <button
                                type="button"
                                onClick={() => setImportingFrom(app.platform as "discord" | "slack")}
                                className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-white/[0.03] px-3 py-2 text-xs font-medium text-zinc-300 transition-colors hover:border-white/20 hover:text-white"
                                title={`Import existing questions from ${app.name}`}
                              >
                                <Download className="h-3.5 w-3.5" strokeWidth={1.5} />
                                Import FAQs
                              </button>
                            )}
                            <ConnectButton
                              platform={app.platform}
                              eventId={eventId}
                              state={status?.[app.platform]}
                              redirectReason={platformReason}
                              onConnect={() => handleConnect(app.platform)}
                              onRefresh={refresh}
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  </SpotlightCard>
                </motion.div>
              );
            })}
          </div>

          {/* Web widget — no OAuth, just a script tag. */}
          <SpotlightCard className="mt-4 p-5 sm:p-6" interactive={false}>
            <div className="flex flex-wrap items-start justify-between gap-4">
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
                      script tag · no OAuth
                    </StatusBadge>
                  </div>
                  <p className="mt-1 text-[13px] leading-relaxed text-zinc-400">
                    Embed a chat widget on your event website. No connection needed — drop one
                    script tag before{" "}
                    <code className="rounded bg-white/[0.06] px-1 py-0.5 font-mono text-[11px] text-zinc-300">
                      &lt;/body&gt;
                    </code>
                    .
                  </p>
                </div>
              </div>
            </div>

            <div className="mt-5">
              <SectionLabel>Install snippet</SectionLabel>
              {widgetSnippet ? (
                <div className="flex items-stretch gap-2">
                  <code className="min-w-0 flex-1 overflow-x-auto whitespace-nowrap rounded-xl border border-white/[0.07] bg-black/40 px-3.5 py-3 font-mono text-[11px] text-indigo-200">
                    {widgetSnippet}
                  </code>
                  <button
                    type="button"
                    onClick={async () => {
                      await navigator.clipboard.writeText(widgetSnippet);
                      setCopied(true);
                      window.setTimeout(() => setCopied(false), 1800);
                    }}
                    className={cn(
                      "inline-flex shrink-0 items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-medium transition-colors",
                      copied
                        ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                        : "border-white/[0.08] bg-white/[0.03] text-zinc-300 hover:border-white/20 hover:text-white"
                    )}
                  >
                    {copied ? (
                      <Check className="h-3.5 w-3.5" strokeWidth={2} />
                    ) : (
                      <Copy className="h-3.5 w-3.5" strokeWidth={1.5} />
                    )}
                    {copied ? "Copied" : "Copy"}
                  </button>
                </div>
              ) : (
                <p className="text-xs text-zinc-500">Select an event to get your snippet.</p>
              )}
            </div>

            <p className="mt-4 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-zinc-500">
              <Plug className="h-3.5 w-3.5 text-zinc-600" strokeWidth={1.5} />
              Paste it inside the{" "}
              <code className="rounded bg-white/[0.06] px-1 py-0.5 font-mono text-[10px] text-zinc-300">
                &lt;body&gt;
              </code>{" "}
              of your website.
              <a
                href="https://console.discord.com/developers/applications"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-0.5 text-indigo-300 hover:text-indigo-200 hover:underline"
              >
                Discord apps <ExternalLink className="h-3 w-3" strokeWidth={1.5} />
              </a>
            </p>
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
    </DashboardPage>
  );
}
