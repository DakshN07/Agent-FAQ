"use client";

import { useState } from "react";
import { ChevronDown, ListChecks } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Step-by-step connection guide shown on the Integrations page for the two live
 * channels (Discord and Telegram).
 *
 * Screenshots live in `frontend/public/setup/` and are referenced by the paths
 * below. They are optional: if a file is missing, `<SetupImage>` hides itself
 * so the page still renders cleanly (and steps remain readable on their own).
 */

type SetupStep = {
  title: string;
  body: string;
  image?: string;
  imageAlt?: string;
};

const GUIDES: Record<
  "discord" | "telegram",
  { title: string; steps: SetupStep[] }
> = {
  discord: {
    title: "How to connect Discord",
    steps: [
      {
        title: "Click Connect Discord",
        body: "You'll be taken to Discord's own authorization page. Sign in if you aren't already.",
      },
      {
        title: "Pick your server",
        body: "Choose the Discord server where the bot should answer questions. You need the Manage Server permission on that server.",
        image: "/setup/discord-select-server.png",
        imageAlt: "Discord authorization screen with the server picker",
      },
      {
        title: "Approve the permissions",
        body: "Click Authorize. Agent-FAQ asks only for View Channels, Send Messages and Read Message History — never Administrator.",
        image: "/setup/discord-authorize.png",
        imageAlt: "Discord permissions screen showing the Authorize button",
      },
      {
        title: "Check channel access",
        body: "Open the channel where the bot should answer. Make sure Agent-FAQ can View Channel, Send Messages and Read Message History. For a private channel, add the bot under Edit Channel -> Permissions.",
      },
      {
        title: "Test it in Discord",
        body: "Send a question in that channel. The reply is posted in the same channel, on Discord only. If the bot ignores normal messages, the server operator must enable Message Content Intent in the Discord Developer Portal -> Bot -> Privileged Gateway Intents.",
      },
    ],
  },
  telegram: {
    title: "How to connect Telegram",
    steps: [
      {
        title: "Create a bot with @BotFather",
        body: "Open Telegram, start a chat with @BotFather and send /newbot. Follow the prompts to choose a name and username.",
        image: "/setup/telegram-botfather.png",
        imageAlt: "BotFather chat in Telegram showing the /newbot command",
      },
      {
        title: "Copy the bot token",
        body: "BotFather replies with an HTTP API token. Copy it exactly and keep it private.",
        image: "/setup/telegram-token.png",
        imageAlt: "BotFather reply showing the new bot token",
      },
      {
        title: "Connect it here",
        body: "Click Connect on the Telegram card, paste the token and verify. We check it with Telegram before saving it.",
      },
      {
        title: "Create your FAQ group",
        body: "Create a Telegram group for attendee questions (or use an existing one). Open the group, tap Add Members, search for your bot's @username, and add it.",
      },
      {
        title: "Turn off privacy mode",
        body: "Open @BotFather, send /setprivacy, choose your bot, and tap Disable. With privacy mode on, Telegram only delivers commands and replies to the bot — normal group questions and inline @mentions never reach it.",
      },
      {
        title: "Re-add the bot (or make it admin)",
        body: "Telegram applies the privacy change when the bot rejoins. Remove the bot from the group and add it again. Or promote it: Group Info -> Administrators -> Add Admin -> select your bot. Admin bots receive every message.",
      },
      {
        title: "Test it in the group",
        body: "Send a normal question in the group without a command or @mention. The reply should appear in that same group. If the bot stays silent, privacy mode is still on or the bot was not re-added/admin — repeat the previous two steps.",
        image: "/setup/telegram-chat.png",
        imageAlt: "Telegram group chat with the connected bot answering a question",
      },
    ],
  },
};

function SetupImage({ src, alt }: { src: string; alt: string }) {
  const [hidden, setHidden] = useState(false);
  if (hidden) return null;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={alt}
      loading="lazy"
      decoding="async"
      onError={() => setHidden(true)}
      className="mt-3 w-full max-w-md rounded-xl border border-white/[0.08] bg-black/20"
    />
  );
}

export default function ChannelSetupGuide({
  platform,
}: {
  platform: "discord" | "telegram";
}) {
  const guide = GUIDES[platform];
  const [open, setOpen] = useState(false);

  return (
    <div className="mt-4 rounded-xl border border-white/[0.06] bg-white/[0.015]">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left"
      >
        <span className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.14em] text-indigo-300">
          <ListChecks className="h-3.5 w-3.5" strokeWidth={1.5} />
          {guide.title}
        </span>
        <ChevronDown
          className={cn(
            "h-3.5 w-3.5 text-zinc-500 transition-transform duration-200",
            open && "rotate-180"
          )}
          strokeWidth={1.5}
        />
      </button>

      {open && (
        <ol className="space-y-3 border-t border-white/[0.06] px-3.5 py-3.5">
          {guide.steps.map((step, index) => (
            <li key={step.title} className="flex gap-3">
              <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-indigo-400/25 bg-indigo-500/10 font-mono text-[10px] font-medium text-indigo-200">
                {index + 1}
              </span>
              <div className="min-w-0">
                <div className="text-xs font-medium text-zinc-200">{step.title}</div>
                <p className="mt-0.5 text-[11px] leading-relaxed text-zinc-400">{step.body}</p>
                {step.image && step.imageAlt && (
                  <SetupImage src={step.image} alt={step.imageAlt} />
                )}
              </div>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
