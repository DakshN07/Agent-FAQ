# FAQ Agent — AI Support Bot

An AI assistant that answers your users' questions automatically.

You give it a list of FAQs. It reads each incoming question, figures out the *meaning* (not just the keywords), and replies with the right answer — on **Discord** and **Telegram**. **Slack** and the **web widget** are coming soon. Every reply goes back to the same app and the same channel/chat it came from, never anywhere else.

---

## Table of contents

- [What it does](#what-it-does)
- [Quick start](#quick-start)
- [What you need to install](#what-you-need-to-install)
- [Step 1 — Start the database services](#step-1--start-the-database-services)
- [Step 2 — Configure the backend](#step-2--configure-the-backend)
- [Step 3 — Start the backend](#step-3--start-the-backend)
- [Step 4 — Start the frontend](#step-4--start-the-frontend)
- [Step 5 - Get your AI keys](#step-5--get-your-ai-keys)
- [Connecting channels (Discord & Telegram)](#connecting-channels-discord--telegram)
- [Understanding the ports](#understanding-the-ports)
- [How the AI actually answers](#how-the-ai-actually-answers)
- [Troubleshooting](#troubleshooting)
- [Deploying](#deploying)
- [Project layout](#project-layout)
- [API reference](#api-reference)

---

## What it does

- **Semantic matching** — a user asking "how do I reset my pwd?" matches an FAQ titled "Password reset". No keyword lists.
- **Answers from your FAQs only** — if nothing matches closely enough, it says so instead of inventing an answer.
- **Live inbox** — new questions arrive in the dashboard in real time, and you can reply as a human.
- **Unanswered questions get collected** — anything the bot can't answer is saved so you know what to write an FAQ for next.
- **Moderation** — spam and abuse are filtered before your users reach a real person.

---

## Quick start

```bash
git clone https://github.com/DakshN07/Agent-FAQ.git
cd Agent-FAQ

npm install                # backend
cd frontend && npm install && cd ..   # frontend

cp .env.example .env       # then edit it (see Step 2)
cp frontend/.env.example frontend/.env.local

docker compose up -d       # starts MongoDB and Redis

npm run dev                          # terminal 1 — API on :4000
cd frontend && npm run dev           # terminal 2 — UI on :3000
```

Open **http://localhost:3000**, create an account, and paste your AI key when asked.

---

## What you need to install

| Tool | Version | Why |
|------|---------|-----|
| [Node.js](https://nodejs.org) | 18 or newer | Runs the backend and frontend |
| [Docker Desktop](https://www.docker.com/products/docker-desktop/) | any | Runs MongoDB and Redis - saves you installing them by hand |
| A [Mistral](https://mistral.ai) account | API billing enabled | The AI that answers questions. Free mode does not include API usage — enable pay-as-you-go with prepaid credits (or a plan that includes API usage). |

You also need Docker's memory to be at least 2 GB (Docker Desktop → Settings → Resources).

---

## Step 1 — Start the database services

The app needs only two supporting services, and `docker compose` starts both at once:

```bash
docker compose up -d
```

That starts:

| Service | Port | What it's for |
|---------|------|----------------|
| **MongoDB** | 27017 | Stores your FAQs, users, conversations, and FAQ embeddings for semantic search |
| **Redis** | 6379 | Keeps you signed in across server restarts (optional) |

FAQ embeddings live directly on each FAQ document in MongoDB and are searched there with cosine similarity, so no separate vector database or account is required.

> **Redis is genuinely optional.** If you skip it, sessions live in memory and you just have to log in again whenever the server restarts.

To start only what you need:

```bash
docker compose up -d mongo             # skip Redis
```

Check they're healthy:

```bash
docker compose ps
```

If you use a local MongoDB installation or a hosted MongoDB Atlas cluster instead of Docker, just set `MONGO_URI` in `.env` and skip the Mongo container.

---

## Step 2 — Configure the backend

Copy the example file and open it:

```bash
cp .env.example .env
```

For local development you only need to change one thing:

```env
JWT_SECRET=<paste any long random string>
```

Generate one with:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

Everything else already has a working default. The full list, with what each one is for:

| Variable | Required? | What it does |
|----------|-----------|--------------|
| `MONGO_URI` | **yes** | Where your data lives. Defaults to local MongoDB. |
| `JWT_SECRET` | **yes** | Signs your login sessions. Use a long random string. |
| `PORT` | no | Which port the API listens on. Defaults to `4000`. |
| `CORS_ORIGINS` | in production | Which website may call the API. Set to your frontend's URL. |
| `FRONTEND_URL` | in production | Public frontend URL used for OAuth return redirects, invite links, password reset links and emails. |
| `RESEND_API_KEY`, `EMAIL_FROM` | for email delivery | Sends team invite and password reset emails through Resend's HTTPS API. Requires a verified sending domain; best deliverability. |
| `BREVO_API_KEY`, `EMAIL_FROM` | for email delivery without a domain | No-domain HTTPS alternative. Sends team invites and password resets through Brevo using a single verified sender email (for example the admin's email). Requires `EMAIL_FROM` to match the exact Brevo-verified address; free plan allows about 300 sends/day. |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` | no | Alternative SMTP delivery via nodemailer, used only when both `RESEND_API_KEY` and `BREVO_API_KEY` are empty. |
| `REDIS_URL` | no | Shared session store. Leave blank locally. |
| AI keys | n/a | **No server-wide AI keys.** Every user adds their own Mistral key (required) and optional free Gemini key in Settings → API Keys. |
| `SENTRY_DSN` | no | Error tracking. Optional. |
| `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET` | for Discord connect | Lets users connect a Discord server with one click. See "Connecting channels". |
| `TELEGRAM_BOT_TOKEN` | no | Legacy fallback bot token. Not needed — users paste their own @BotFather token in the dashboard. |
| `SLACK_CLIENT_ID`, `SLACK_CLIENT_SECRET`, `SLACK_SIGNING_SECRET` | no | Not needed right now — Slack is **coming soon** (backend support is kept in the repo). |

The server refuses to start if `MONGO_URI` or `JWT_SECRET` is missing, and will refuse a known placeholder `JWT_SECRET` in production.

### Email delivery for team invites and password resets

Both flows use the same configured sender, and both use HTTPS so they work on Render Free. Provider priority is **Resend → Brevo → SMTP**. Leave higher-priority keys empty to use a lower-priority option.

- **Best deliverability: Resend with a verified domain.** Create a key at [resend.com](https://resend.com), add your domain (or a subdomain like `send.yourdomain.com`) and its DNS records, then set `RESEND_API_KEY` and `EMAIL_FROM` to an address on that verified domain, for example `Agent-FAQ <noreply@send.yourdomain.com>`.
- **No domain needed: Brevo with a single verified sender.** Add the admin's email under Brevo → Senders & IPs → Senders, enter the verification code sent to that mailbox, and create an API key. Then set `BREVO_API_KEY` and `EMAIL_FROM` to that exact verified address, for example `Agent-FAQ <admin@example.com>`. This also powers "Forgot password?" emails. The free plan allows about 300 sends/day. Deliverability from a free-mail address (like `@gmail.com`) is weaker than a verified domain, so test carefully before relying on it for real users.
- **Alternative: SMTP.** Set `SMTP_HOST`, `SMTP_PORT` (usually `587`), `SMTP_USER`, `SMTP_PASS` and `SMTP_FROM`. SMTP is only used when both `RESEND_API_KEY` and `BREVO_API_KEY` are empty, and Render Free blocks outbound SMTP ports.

Invitations are sent through the configured verified sender with the inviter's name in the From label and `Reply-To` set to the inviter's account email. Mail providers require sender verification, so the raw From address cannot literally be an arbitrary teammate's personal email address without a verified sender; clicking Reply still goes straight to them.

If email is not configured or delivery fails, the Team page still keeps the pending invitation and shows an amber notice with a **copyable signed invite link** instead of falsely claiming the email was sent. Password reset links are single-use, expire after 30 minutes, are stored only as hashes, and resetting a password revokes every existing session.

**Password reset UI is parked for now.** The backend endpoints and reset pages are kept for later, but the login page hides "Forgot password?" and shows a "save your password" reminder on login/signup instead. Direct visits to `/forgot-password` and `/reset-password` redirect to `/login`. Once a verified sender is configured, set `NEXT_PUBLIC_PASSWORD_RESET_ENABLED=true` in Vercel and redeploy to bring the reset UI back.

---

## Step 3 — Start the backend

```bash
npm run dev
```

You should see:

```
info: 🚀 API Server running in development mode on port 4000
info: ✅ MongoDB Connected to mongodb://localhost:27017/agentfaq
```

Verify it works:

```bash
curl http://localhost:4000/health
```

A healthy response looks like this:

```json
{
  "status": "ok",
  "database": "connected",
  "ai": {
    "mode": "byok",
    "note": "AI keys are stored per user. This server does not use shared AI keys."
  },
  "vectorDb": {
    "status": "ok",
    "backend": "mongodb",
    "collection": "faqs",
    "exists": false,
    "totalFaqs": 0,
    "points": 0,
    "missingEmbeddings": 0,
    "latencyMs": 12
  }
}
```

- `vectorDb.exists: false` means no FAQ has been saved yet. Once you add or import a FAQ, its embedding is stored on the FAQ document in MongoDB and `points` increases.
- `vectorDb.status: "uninitialized"` means FAQs exist but none have embeddings yet - set a Mistral key and run `node scripts/backfill-embeddings.js`.
- `vectorDb.status: "error"` means MongoDB is disconnected or the health query failed. See [Troubleshooting](#troubleshooting).
- `missingEmbeddings` shows how many FAQs still need a vector; they won't match questions until backfilled.

---

## Step 4 — Start the frontend

In a **second terminal**:

```bash
cd frontend
npm run dev
```

Open **http://localhost:3000** and create your account.

### The frontend config file

```bash
cp .env.example .env.local
```

```env
NEXT_PUBLIC_API_URL=http://localhost:4000
# Optional: password reset UI stays hidden until an email sender is ready.
# NEXT_PUBLIC_PASSWORD_RESET_ENABLED=true
```

`NEXT_PUBLIC_API_URL` must point at the **backend** port, not the frontend port.

---

## Step 5 — Get your AI keys

This is the step that switches the AI from off to on.

### Why you need one

The AI matches questions to FAQs by converting both into a numeric "meaning" (an *embedding*). That requires an AI model, which requires an API key. Agent-FAQ is **strictly bring-your-own-key**: every user adds their own key, so usage is billed to that user and can be revoked at any time.

There are deliberately **no server-wide `MISTRAL_API_KEY` or `GEMINI_API_KEY` variables**. The server stores each user's key encrypted and only decrypts it for that user's request. The operator never spends their own tokens on consumer traffic, no matter how many users sign up.

Mistral's **Free mode does not include API usage**. In [Mistral Console](https://console.mistral.ai) enable **pay-as-you-go with prepaid credits** or move to a plan that includes API usage. Otherwise API keys return **HTTP 402 (code 2314)** even while the Studio usage meter shows 0%.

### Getting it

1. Sign up at [mistral.ai](https://mistral.ai)
2. Open Billing and enable **pay-as-you-go with prepaid credits** (or upgrade to a plan with API usage)
3. Go to the [API keys page](https://console.mistral.ai/api-keys)
4. Click **Create new key**, give it any name, copy it

### Adding it

When you create your account, the app walks you straight to a **"Connect your AI"** step with a box to paste it in. If you skipped it, go to **Settings → API Keys** any time.

When you paste a key, the server **verifies it against Mistral before saving it**. If the key is wrong you get an error immediately instead of silent failures later.

### How your key is handled

- Verified live against Mistral (and Google, for the optional Gemini key), then encrypted with **AES-256-GCM** before being stored
- Marked `select: false` in the database, so it can't leak into an ordinary query
- **Never sent back to the browser** - not even masked-and-returned
- Decrypted only at the moment of an API call for that same user

### Optional: add a free Gemini key (recommended)

Mistral handles matching and answering. **Gemini is only used when you create an event**: it reads your description and writes the starter FAQs. Google AI Studio has a free tier, so this is a nice thing to switch on — your wallet will thank you.

1. Open [aistudio.google.com/apikey](https://aistudio.google.com/apikey)
2. Click **Create API key** and copy it
3. Go to **Settings → API Keys → Gemini** and paste it

If you skip Gemini, the app does **not** invent generic FAQs. You can add FAQs manually, or add the key and create the event again so the description can be turned into FAQs.

The same rules apply: verified live against Google, encrypted with **AES-256-GCM**, `select: false`, never returned to the browser, and decrypted only when generating starter FAQs.

### Why there is no shared server key

A shared key would mean the operator pays for every consumer's questions. That works for a local demo, but it is the wrong default for a product: one popular event could burn through the operator's quota, and every user would be spending someone else's account.

So Agent-FAQ has no shared AI key fallback. If a user has not added a Mistral key, AI matching is disabled for that user until they add one. Gemini is optional and follows the same rule.

One-off maintenance scripts (`seed.js`, `scripts/backfill-embeddings.js`) are different: they are run by the operator on their own machine, so they can read `MISTRAL_API_KEY` from your shell. The live API never reads that variable.

If you previously set `MISTRAL_API_KEY` or `GEMINI_API_KEY` in Render/Vercel, delete them. They are ignored by the running API now, and keeping them around only makes it look like the server might pay for user traffic.

---

## Connecting channels (Discord & Telegram)

**Live now:** Discord and Telegram. **Coming soon:** Slack and the web widget — both
cards appear on the Integrations page with a "Coming soon" badge and cannot be
connected yet (their backend code stays in the repo for when they ship).

This is the **Integrations** page in the dashboard. A user clicks **Connect**,
approves the provider's own screen (or pastes a Telegram bot token), and lands
back on your site with the button showing *Connected*. The page also shows the
step-by-step guide (with screenshots) right inside each channel card.

```
Dashboard                Your API                  Discord                  Back to your site
   │                        │                         │                         │
   │ POST /api/oauth/       │                         │                         │
   │   discord/connect      │                         │                         │
   │───────────────────────►│                         │                         │
   │  { authorizeUrl }      │                         │                         │
   │◄───────────────────────│                         │                         │
   │                                                                          │
   │  browser goes straight to Discord ─────────────────────────────────────► │
   │                                            user picks server             │
   │                                            and approves permissions      │
   │                                                                          │
   │  ◄───────────────────────────────────────────────────────────────────────┤
   │      GET /api/oauth/discord/callback?code=…&state=…                      │
   │                        │  verify state, swap code for a token,           │
   │                        │  store it encrypted, start the bot              │
   │  ◄──────────────────────────────────────────────────────────────────────┤
   │      302 → /dashboard/integrations?connected=discord                     │
```

Only **one** redirect, straight to the provider. Nothing is copied around by hand.

### Replies stay in the app they came from

When a message arrives from Discord or Telegram, the reply is sent through
**that same platform's adapter only**, back to the **same channel/chat** the
message came from:

- **Telegram** message in chat `X` → reply goes to Telegram chat `X`. Never to Discord.
- **Discord** message in channel `Y` → reply goes to Discord channel `Y`. Never to Telegram.
- Human replies from the Live Inbox and "Answer from Organizer" notifications use
  the same source-platform adapter and destination.
- If the originating platform is disconnected, the reply is not sent to any other
  platform as a fallback.

This behaviour is covered by `tests/replyRouting.test.js`.

### What each platform asks for

| Platform | Scopes requested | Why |
|----------|------------------|-----|
| Discord | View Channels, Send Messages, Read Message History | The minimum to read a question and reply to it. **Not** Administrator. |
| Telegram | *(none — you paste a token)* | Telegram has no bot OAuth at all. |
| Slack | *(coming soon)* | Adapter exists but the card is hidden behind "Coming soon". |
| Web widget | *(coming soon)* | Script-tag embed; hidden behind "Coming soon". |

### User steps shown on the Integrations page

**Discord**

1. Click **Connect Discord** → you're taken to Discord's authorization page.
2. Sign in and **pick the server** where the bot should answer (you need
   *Manage Server* permission on that server).
3. Click **Authorize** to grant View Channels, Send Messages and Read Message History.
4. You return as **Connected**. Send a question in any channel (or use the
   channel picker to restrict it) — the reply is posted in that same channel only.

**Telegram**

1. Open Telegram, chat with **@BotFather**, send `/newbot` and follow the prompts.
2. Copy the HTTP API token BotFather gives you (keep it private).
3. Click **Connect** on the Telegram card, paste the token and verify. We check
   it live against Telegram before saving it.
4. Create a Telegram group for FAQ questions (or use an existing one), then add
   your bot: **Group → Add Members → search the bot's @username → Add**.
5. Open **@BotFather** again, send `/setprivacy`, choose your bot, and tap
   **Disable**. This is what lets the bot read normal group messages instead of
   only commands and @mentions.
6. Telegram applies the privacy change when the bot rejoins. **Remove the bot
   from the group and add it again**, or promote it:
   **Group Info → Administrators → Add Admin → select your bot**. Admin bots
   receive every message.
7. Send a question in the group **without @mentioning the bot**. The reply comes
   back in that same group only. If it still only answers mentions, privacy mode
   is still on or the bot is not an admin — repeat steps 5–6.

> **Why this matters:** Telegram bots have privacy mode enabled by default. With
> it on, the bot only receives commands and messages that mention it, so it
> cannot answer ordinary group questions. Disabling privacy mode (or making the
> bot a group admin) is the exact switch that grants read access.

### Setup screenshots

The Integrations page loads these screenshots from `frontend/public/setup/` and
hides any that are missing (the text steps remain readable on their own).

| File | What it should show |
|------|---------------------|
| `discord-select-server.png` | Discord authorization page with the "Choose a server" picker |
| `discord-authorize.png` | Discord permissions screen with scopes and the Authorize button |
| `telegram-botfather.png` | Telegram chat with @BotFather after sending `/newbot` |
| `telegram-token.png` | @BotFather's reply containing the HTTP API token (redact the real token) |
| `telegram-chat.png` | Telegram chat with the connected bot answering a question |

### Operator setup: Discord (one-time)

1. Go to the [Discord Developer Portal](https://discord.com/developers/applications) → **New Application**.
2. **OAuth2** → **Redirects** → add `https://your-api.com/api/oauth/discord/callback`
   (locally: `http://localhost:4000/api/oauth/discord/callback`).
3. **Bot** → enable **Message Content Intent** (the adapter requests `MessageContent`).
4. Copy the **Client ID** and **Client Secret** into the backend environment as
   `DISCORD_CLIENT_ID` / `DISCORD_CLIENT_SECRET`, then restart the API.
5. Done — users now get the one-click Connect button. If those env vars are missing,
   the card shows "Setup required" with the exact redirect URL to copy.
   The app requests `bot applications.commands` with minimal permissions
   `68608` (View Channels, Send Messages, Read Message History) — not Administrator.
   `DISCORD_TOKEN` is only a legacy single-bot fallback and isn't needed.

### Operator setup: Telegram

Telegram needs **no server credentials**. Every user creates their own bot via
**@BotFather** and pastes the token into the dashboard dialog; the backend
verifies it with `getMe`, encrypts it, and starts long-polling immediately.
`TELEGRAM_BOT_TOKEN` is only a legacy fallback and isn't needed.

### Channel allow-lists (optional)

After a channel is connected, you can restrict where the bot answers:

- **Discord:** use **All channels / Channels (n)** on the card to pick channels.
- **Telegram:** save chat IDs through `PUT /api/events/:eventId/integrations/telegram/channels`
  (e.g. `-1001234567890`).

An empty list means **all channels/chats** the bot can see. Changes restart the
adapter immediately.

### Importing FAQs you already wrote

Once **Discord** is connected, **Import FAQs** pulls in questions you've already
answered there. A *pinned message with a reply* becomes one FAQ: the pin is the
question, the first reply is the answer.

**Telegram can't do this.** The Telegram Bot API gives bots no access to chat history —
there is nothing to read. Slack import is coming later with Slack itself.

---

## Understanding the ports

Two servers run at once, so they use different ports:

| Port | What's on it | Start it with |
|------|--------------|---------------|
| **3000** | The website you look at | `cd frontend && npm run dev` |
| **4000** | The API the website talks to | `npm run dev` |

Running both on 3000 is the single most common setup mistake — the second one fails to start, and the first ends up calling itself. If you change one port, change it in three places:

| What | Where |
|------|-------|
| API port | `PORT` in `.env` |
| Where the website looks for the API | `NEXT_PUBLIC_API_URL` in `frontend/.env.local` |
| Who may call the API | `CORS_ORIGINS` in `.env` (set this to the **frontend** URL) |

---

## How the AI actually answers

When a question arrives, it passes through four agents in sequence:

1. **Moderation** — is this spam, abuse, or a scam? Flags it and stops.
2. **Supervisor** — route it to the right specialist.
3. **FAQ agent** — turn the question into a vector, search the event's FAQ embeddings stored in MongoDB for the closest FAQs, and answer using only what it found. If the best match is below your similarity threshold, it declines instead of guessing.
4. **Analytics agent** — for admin questions about usage.

**Your similarity threshold** is how confident the match must be. It's set per event, falls back to the global setting, and defaults to `0.85`. Higher means the bot only answers when it's very sure — fewer wrong answers, more escalations. Lower means it answers more, but may stretch.

A question the bot can't confidently answer gets saved to **Unknown Questions** so you can turn it into a real FAQ.

---

## Troubleshooting

### `vectorDb.status: "error"` or `"uninitialized"`

- **`error`** means MongoDB is disconnected or the health query failed. Check the `database` field in `/health` and make sure MongoDB is reachable. For Docker:

  ```bash
  docker compose up -d mongo
  docker compose ps          # confirm it's up
  ```

  Still failing? Check `MONGO_URI` in `.env` points at your MongoDB instance.

- **`uninitialized`** means FAQs exist in MongoDB but none have embeddings yet. Add your own Mistral key in Settings → API Keys, then run (with the same key exported in your shell):

  ```bash
  node scripts/backfill-embeddings.js
  ```

### The AI answers everything with "I couldn't find a verified answer"

The bot found no FAQ above your threshold. In order of likelihood:

1. **No AI key saved** — check Settings → API Keys.
2. **Your FAQs have no embeddings** - this happens if they were imported before an AI key existed. Check `missingEmbeddings` in `/health` and regenerate them:

   ```bash
   node scripts/backfill-embeddings.js
   ```

3. **Your threshold is too high** - lower it in Settings.

### `Port 4000 is already in use`

Something else is on that port:

```bash
# Windows
netstat -ano | findstr :4000
# macOS / Linux
lsof -i :4000
```

Or change `PORT` in `.env` and update the two other places listed above.

### `MongooseServerSelectionError`

MongoDB isn't running or `MONGO_URI` is wrong.

```bash
docker compose up -d mongo
```

### The website loads but every request fails

Almost always `NEXT_PUBLIC_API_URL`. Check `frontend/.env.local` points at the **API** port (4000 locally). Restart Next.js after changing it — env vars are read at startup.

### Creating an event is slow or hangs

Starter FAQ generation calls an AI provider. It now runs in the background and no longer blocks, but if it's very slow the provider key is probably missing. It works fine without one.

---

## Deploying

### Frontend → Vercel

1. Push to GitHub, then import the repo at [vercel.com](https://vercel.com)
2. Set **Root Directory** to `frontend`
3. Add `NEXT_PUBLIC_API_URL=https://your-api.onrender.com`
   - Password reset UI stays parked until you are ready: add `NEXT_PUBLIC_PASSWORD_RESET_ENABLED=true` later if you want the "Forgot password?" link and reset pages active.

### Backend → Render

A [`render.yaml`](./render.yaml) blueprint is included. Otherwise create a Web Service with:

| Setting | Value |
|---------|-------|
| Build command | `npm install` |
| Start command | `node server.js` |

Environment variables:

```env
NODE_ENV=production
MONGO_URI=<your MongoDB Atlas URI>
JWT_SECRET=<64+ random characters>
CORS_ORIGINS=https://your-frontend.vercel.app
FRONTEND_URL=https://your-frontend.vercel.app
REDIS_URL=<your Redis URL>

# Discord one-click connect (required for the Discord card to work)
DISCORD_CLIENT_ID=<Discord Developer Portal → OAuth2 → Client ID>
DISCORD_CLIENT_SECRET=<Discord Developer Portal → OAuth2 → Client Secret>

# No AI keys here on purpose. Every user brings their own Mistral/Gemini key.
SENTRY_DSN=<error tracking>
# Email delivery - both team invites and password resets use this sender
# Priority: Resend -> Brevo -> SMTP. Leave higher-priority keys empty.
#
# Best deliverability (requires a verified domain):
RESEND_API_KEY=<Resend API key>
# No-domain option (Brevo single verified sender - EMAIL_FROM must match it):
# BREVO_API_KEY=
EMAIL_FROM=Agent-FAQ <noreply@your-verified-domain.com>
# Alternative SMTP (only used when RESEND_API_KEY and BREVO_API_KEY are empty):
# SMTP_HOST= SMTP_PORT=587 SMTP_USER= SMTP_PASS= SMTP_FROM=
```

The frontend also needs `NEXT_PUBLIC_API_URL=https://your-api.onrender.com`
(Vercel → Project Settings → Environment Variables; redeploy after changing it,
since `NEXT_PUBLIC_*` values are baked in at build time). Password reset UI is
parked by default; set `NEXT_PUBLIC_PASSWORD_RESET_ENABLED=true` later when
email delivery is ready.

> Set `CORS_ORIGINS` to your **frontend** URL (no trailing slash). This is the most
> common production misconfiguration, and it presents as "every API call fails in
> the browser but works in curl".

### Deployed channel checklist

1. Deploy the backend to Render (or wherever) and note its public URL, e.g.
   `https://agent-faq-api.onrender.com`.
2. Deploy the frontend to Vercel with `NEXT_PUBLIC_API_URL` pointing at that backend URL.
3. Backend env: set `CORS_ORIGINS` and `FRONTEND_URL` to your Vercel URL, plus
   `MONGO_URI`, `JWT_SECRET`, and `REDIS_URL`. FAQ embeddings are stored in MongoDB,
   so there is no separate vector database to configure.
4. **Discord (one-time operator step):**
   - Discord Developer Portal → your app → **OAuth2 → Redirects** → add
     `https://<your-backend>/api/oauth/discord/callback`.
   - **Bot → Message Content Intent** → enable.
   - Render env → add `DISCORD_CLIENT_ID` and `DISCORD_CLIENT_SECRET` → save/redeploy.
   - Open your deployed app → **Integrations**. The Discord card should show the
     normal **Connect** button (if the credentials are missing it shows
     "Setup required" with the exact callback URL to copy).
5. **Telegram:** no server env needed. Users click Connect and paste their
   @BotFather token in the dialog.
6. `SLACK_CLIENT_ID`, `SLACK_CLIENT_SECRET`, `SLACK_SIGNING_SECRET`, and the web
   widget need **nothing** right now — both are marked "Coming soon" in the UI.

> **MongoDB Atlas:** allow Render's outbound IPs (or `0.0.0.0/0` for testing) in
> Atlas → Network Access, and use a dedicated database name in `MONGO_URI`.
> **Render port:** Render supplies `PORT` automatically; if you use the included
> [`render.yaml`](./render.yaml), it sets `PORT=10000` and `healthCheckPath: /health`.

### Everything with Docker

```bash
docker compose up -d --build
```

The website is then on **http://localhost**.

---

## Project layout

```
Agent-FAQ/
├── adapters/          Channel bots (Discord + Telegram live; Slack kept for "coming soon")
├── config/            Environment validation, Swagger
├── frontend/          Next.js dashboard
├── libs/              Shared clients (DB, Redis, sessions)
├── middleware/        Auth, validation, error handling
├── models/            MongoDB schemas
├── routes/            API endpoints
├── services/
│   ├── langgraph/     The four AI agents
│   ├── ai.js          Starter FAQ generation
│   ├── embedding.js   Question → vector
│   ├── mistralKey.js  Per-user AI key handling
│   └── vectorStore.js MongoDB FAQ embedding search
├── utils/             Logger, crypto, helpers
├── server.js          API entry point
└── tests/             Test suite
```

---

## API reference

Interactive docs are at **http://localhost:4000/api-docs** (disabled in production).

### Health

| Method | Path | Purpose |
|--------|------|---------|
| GET | `/health` | Database, AI-key, and vector-store status |

### Authentication

| Method | Path | Purpose |
|--------|------|---------|
| POST | `/api/auth/register` | Create an account |
| POST | `/api/auth/login` | Sign in |
| POST | `/api/auth/logout` | Sign out |
| POST | `/api/auth/refresh` | Rotate the session token |
| GET | `/api/auth/me` | Current user |
| PUT | `/api/auth/password` | Change password |
| POST | `/api/auth/accept-invite` | Join a team |
| POST | `/api/auth/accept-invite-existing` | Signed-in account accepts a team invite |
| POST | `/api/auth/forgot-password` | Email a single-use password reset link |
| POST | `/api/auth/reset-password` | Set a new password using the reset link |
| GET | `/api/auth/mistral-key` | Is a Mistral key configured? |
| PUT | `/api/auth/mistral-key` | Save a Mistral key (verified first) |
| DELETE | `/api/auth/mistral-key` | Remove the Mistral key |
| GET | `/api/auth/gemini-key` | Is a Gemini key configured? |
| PUT | `/api/auth/gemini-key` | Save a Gemini key (verified first) |
| DELETE | `/api/auth/gemini-key` | Remove the Gemini key |

### Events

| Method | Path | Purpose |
|--------|------|---------|
| GET | `/api/events` | Your events |
| POST | `/api/events` | Create an event |
| GET | `/api/events/:id` | One event |
| POST | `/api/events/join` | Join with an invite code |

### Channel integrations

> Connecting uses a browser redirect, so `eventId` goes in the **body** — not the path.
> Only status reads are nested under the event.

| Method | Path | Purpose |
|--------|------|---------|
| POST | `/api/oauth/:platform/connect` | Start a connection. Returns `{ authorizeUrl }` |
| GET | `/api/oauth/:platform/callback` | Where the provider sends the user back |
| GET | `/api/oauth/:platform/status` | Is this platform configured on the server? |
| POST | `/api/oauth/telegram/connect` | Save a Telegram bot token |
| POST | `/api/oauth/telegram/verify` | Check a token before saving it |
| DELETE | `/api/oauth/:platform/disconnect` | Disconnect and delete stored credentials |
| GET | `/api/events/:id/integrations` | Connection state per platform (no tokens) |
| GET | `/api/events/:id/integrations/:platform/channels` | List channels/chat allow-list (Discord) |
| PUT | `/api/events/:id/integrations/:platform/channels` | Save channel allow-list (`{ channelIds }`) |
| POST | `/api/events/:id/integrations/:platform/reconnect` | Retry a connection that failed |
| GET | `/api/events/:id/integrations/:platform/import-sources` | Channels available to import from |
| POST | `/api/events/:id/integrations/:platform/import-faqs` | Import pinned Q&A as FAQs |

`:platform` is `discord` and `telegram` in the UI today; `slack` routes remain in the
backend for the upcoming Slack launch. Import endpoints only work for Discord today.
Web widget routes (`/api/widget/...`) also remain in the backend but are hidden behind
"Coming soon".

### FAQs

> FAQs live under `/api/faqs` and are scoped by an `eventId` — **not** nested under `/api/events/:id/faqs`.

| Method | Path | Purpose |
|--------|------|---------|
| GET | `/api/faqs?eventId=...` | List an event's FAQs |
| POST | `/api/faqs` | Create a FAQ |
| PUT | `/api/faqs/:id` | Update a FAQ |
| DELETE | `/api/faqs/:id` | Delete a FAQ |

### Conversations

| Method | Path | Purpose |
|--------|------|---------|
| GET | `/api/events/:eventId/conversations` | List conversations (paginated) |
| GET | `/api/events/:eventId/conversations/stream` | Live updates (SSE) |
| GET | `/api/events/:eventId/conversations/:id/messages` | Read a thread |
| POST | `/api/events/:eventId/conversations/:id/reply` | Reply as a human |

### AI

| Method | Path | Purpose |
|--------|------|---------|
| GET | `/api/ai/ask?question=...&eventId=...` | Ask the assistant |
| GET | `/api/analytics?eventId=...` | Usage statistics |
| GET | `/api/unknown-questions?eventId=...` | Questions the bot couldn't answer |
| GET | `/api/settings` · PUT `/api/settings` | Read and update settings |

---

## Scripts

| Command | Purpose |
|---------|---------|
| `npm run dev` | Start the API |
| `npm run build:frontend` | Build the dashboard for production |
| `npm test` | Run the test suite |
| `node scripts/backfill-embeddings.js` | Regenerate embeddings for existing FAQs |
| `docker compose up -d` | Start MongoDB and Redis |

---

## Known limitations

- **Slack and the web widget are coming soon** — both appear as "Coming soon" on the
  Integrations page and cannot be connected right now. Discord and Telegram are live.
- **Telegram FAQ import** — Telegram bots get no access to chat history through the Bot API, so there is nothing to import. Add Telegram FAQs by hand.
- **Telegram needs a token, not a click** — unlike Discord, Telegram offers no bot OAuth screen, so connecting it means pasting a token from @BotFather. This is a Telegram limitation, not a design choice.
- **One provider app for Discord** — the Discord OAuth app is configured once by the operator via `DISCORD_CLIENT_ID/SECRET`; users then connect their own servers with one click. Each user's server connection is stored per event and replies stay in the channel that asked.
- **Safari and session cookies** — cross-site refresh cookies can be blocked by Safari's ITP. Chrome, Firefox, and Edge are unaffected. Affected users just sign in again.
- **Single-process OAuth state** — the one-time connection tokens are held in memory, so a server restart mid-connection (or running more than one API instance) invalidates a flow already in progress. Users just click Connect again.

---

## License

MIT — see [LICENSE](./LICENSE).

Built by [Daksh Nayak](https://github.com/DakshN07) and [Ayush Burde](https://github.com/AyushBurde).