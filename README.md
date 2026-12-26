<div align="center">
  <img src="frontend/src/app/icon.svg" alt="Agent-FAQ logo" width="96" height="96" />
  <h1>Agent-FAQ</h1>
  <p><strong>AI support for events — grounded in your FAQs, never off the rails.</strong></p>
  <p>
    <img alt="Next.js 16" src="https://img.shields.io/badge/Next.js-16-000000?style=for-the-badge&logo=nextdotjs&logoColor=white" />
    <img alt="Node.js 18+" src="https://img.shields.io/badge/Node.js-18+-339933?style=for-the-badge&logo=nodedotjs&logoColor=white" />
    <img alt="MongoDB vector search" src="https://img.shields.io/badge/MongoDB-768d-47A248?style=for-the-badge&logo=mongodb&logoColor=white" />
    <img alt="Gemini BYOK" src="https://img.shields.io/badge/Google_Gemini-BYOK-8E75B2?style=for-the-badge&logo=google&logoColor=white" />
  </p>
  <p>
    <img alt="Discord live" src="https://img.shields.io/badge/Discord-Live-5865F2?style=for-the-badge&logo=discord&logoColor=white" />
    <img alt="Telegram live" src="https://img.shields.io/badge/Telegram-Live-26A5E4?style=for-the-badge&logo=telegram&logoColor=white" />
    <img alt="MIT license" src="https://img.shields.io/badge/License-MIT-6366F1?style=for-the-badge" />
  </p>
  <p>
    <a href="#quick-start"><strong>Quick start</strong></a> ·
    <a href="#how-the-ai-actually-answers"><strong>How it works</strong></a> ·
    <a href="#connecting-channels-discord--telegram"><strong>Channels</strong></a> ·
    <a href="#deploying"><strong>Deploy</strong></a> ·
    <a href="#api-reference"><strong>API</strong></a>
  </p>
</div>

---

> **The short version:** Give Agent-FAQ your event FAQs. Connect Discord or Telegram. It understands what attendees are *actually asking*, answers from your knowledge base only, and saves every question it couldn't answer — so you know exactly what to document next.

<p align="center">
  <sub>Discord and Telegram are live · Slack and the web widget are coming soon · Every reply stays in the same app and channel it came from.</sub>
</p>

---

## Table of contents

- [What it does](#what-it-does)
- [Architecture at a glance](#architecture-at-a-glance)
- [Quick start](#quick-start)
- [What you need to install](#what-you-need-to-install)
- [Step 1 — Start the database services](#step-1--start-the-database-services)
- [Step 2 — Configure the backend](#step-2--configure-the-backend)
- [Step 3 — Start the backend](#step-3--start-the-backend)
- [Step 4 — Start the frontend](#step-4--start-the-frontend)
- [Step 5 — Add your Gemini API key](#step-5--add-your-gemini-api-key)
- [Connecting channels (Discord & Telegram)](#connecting-channels-discord--telegram)
- [Understanding the ports](#understanding-the-ports)
- [How the AI actually answers](#how-the-ai-actually-answers)
- [Troubleshooting](#troubleshooting)
- [Deploying](#deploying)
- [Project layout](#project-layout)
- [API reference](#api-reference)
- [Scripts](#scripts)
- [Known limitations](#known-limitations)
- [License](#license)

---

## What it does

| | Feature | What it does |
|---|---------|--------------|
| 🧠 | **Semantic matching** | A user asking *"how do I reset my pwd?"* matches an FAQ titled *"Password reset"*. No keyword lists. |
| 🛡️ | **Grounded answers only** | If nothing matches closely enough, the bot says so instead of inventing an answer. |
| 💬 | **Live inbox** | New questions arrive in the dashboard in real time, and you can jump in and reply as a human. |
| 🔎 | **Unknown Questions** | Anything the bot can't answer is collected so you know what to write an FAQ for next. |
| 🪄 | **Smart FAQ builder** | Paste or edit an event paragraph, let Gemini draft FAQs from its facts, review and edit the drafts, then explicitly add the selected ones to the Knowledge Base. The same generator seeds starter FAQs when an event is created. |
| 🚧 | **Moderation** | Spam and abuse are filtered before your users reach a real person. |

---

## Architecture at a glance

```mermaid
flowchart LR
    D["Discord"] --> BOT["Channel adapters"]
    T["Telegram"] --> BOT
    UI["Next.js dashboard"] --> API["Agent-FAQ API"]
    BOT --> API

    API --> PIPE["Moderation → Supervisor → FAQ agent"]
    PIPE --> DB[("MongoDB · FAQs + 768-d embeddings")]
    API <--> GEM["Google Gemini · user's own key"]
    DB --> PIPE
    PIPE --> BOT
    API --> UI
```

- **Events are the tenant boundary.** FAQs, integrations, conversations, and unknown questions all live inside an event.
- **MongoDB is the vector store.** FAQ and unknown-question embeddings are stored on the documents and searched with cosine similarity — no separate vector database required.
- **Gemini is bring-your-own-key.** Every AI call runs with the acting user's own encrypted Google Gemini key. There is no shared server key.

---

## Quick start

```bash
git clone https://github.com/DakshN07/Agent-FAQ.git
cd Agent-FAQ

npm install                            # backend
cd frontend && npm install && cd ..    # frontend

cp .env.example .env                   # then edit it (see Step 2)
cp frontend/.env.example frontend/.env.local

docker compose up -d                   # starts MongoDB and Redis

npm run dev                            # terminal 1 — API on :4000
cd frontend && npm run dev             # terminal 2 — UI on :3000
```

Open **http://localhost:3000**, create an account, and paste your own Gemini API key when asked.

---

## What you need to install

| Tool | Version | Why |
|------|---------|-----|
| [Node.js](https://nodejs.org) | 18 or newer | Runs the backend and frontend |
| [Docker Desktop](https://www.docker.com/products/docker-desktop/) | any | Runs MongoDB and Redis — saves you installing them by hand |
| A [Google AI Studio](https://aistudio.google.com/apikey) account | Your own Gemini API key | The AI provider for matching, answers, embeddings, moderation, analytics, Smart FAQ drafts, and starter FAQs. Google's free tier has finite quotas, and limits/billing apply per Google Cloud project (extra keys in the same project do not add quota). Free-tier data-use terms can differ from paid plans. |

> [!NOTE]
> Docker's memory should be at least **2 GB** (Docker Desktop → Settings → Resources).

---

## Step 1 — Start the database services

The app needs only two supporting services, and `docker compose` starts both at once:

```bash
docker compose up -d
```

| Service | Port | What it's for |
|---------|------|----------------|
| **MongoDB** | `27017` | Stores your FAQs, users, conversations, and FAQ embeddings for semantic search |
| **Redis** | `6379` | Keeps you signed in across server restarts (optional) |

FAQ embeddings live directly on each FAQ document in MongoDB and are searched there with cosine similarity, so no separate vector database or account is required.

> [!TIP]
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
| `FRONTEND_URL` | in production | Public frontend URL used for OAuth return redirects, invite links, password reset links, and emails. |
| `RESEND_API_KEY`, `EMAIL_FROM` | for email delivery | Sends team invite and password reset emails through Resend's HTTPS API. Requires a verified sending domain; best deliverability. |
| `BREVO_API_KEY`, `EMAIL_FROM` | for email delivery without a domain | No-domain HTTPS alternative. Sends team invites and password resets through Brevo using a single verified sender email (for example the admin's email). Requires `EMAIL_FROM` to match the exact Brevo-verified address; free plan allows about 300 sends/day. |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` | no | Alternative SMTP delivery via nodemailer, used only when both `RESEND_API_KEY` and `BREVO_API_KEY` are empty. |
| `REDIS_URL` | no | Shared session store. Leave blank locally. |
| AI keys | n/a | **No server-wide AI keys.** Every user adds their own Google Gemini key in **Settings → API Keys**. It is the only AI provider and powers matching, answers, embeddings, moderation, analytics, Smart FAQ drafting, and starter FAQs. |
| `SENTRY_DSN` | no | Error tracking. Optional. |
| `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET`, `DISCORD_TOKEN` | for Discord connect | All three are required for one-click Discord. OAuth installs the shared bot into the user's server; `DISCORD_TOKEN` is the Bot token that logs the gateway in. See [Connecting channels](#connecting-channels-discord--telegram). |
| `TELEGRAM_BOT_TOKEN` | no | Legacy fallback bot token. Not needed — users paste their own @BotFather token in the dashboard. |
| `SLACK_CLIENT_ID`, `SLACK_CLIENT_SECRET`, `SLACK_SIGNING_SECRET` | no | Not needed right now — Slack is **coming soon** (backend support is kept in the repo). |

The server refuses to start if `MONGO_URI` or `JWT_SECRET` is missing, and will refuse a known placeholder `JWT_SECRET` in production.

### Email delivery for team invites and password resets

Both flows use the same configured sender, and both use HTTPS so they work on Render Free. Provider priority is **Resend → Brevo → SMTP**. Leave higher-priority keys empty to use a lower-priority option.

- **Best deliverability — Resend with a verified domain.** Create a key at [resend.com](https://resend.com), add your domain (or a subdomain like `send.yourdomain.com`) and its DNS records, then set `RESEND_API_KEY` and `EMAIL_FROM` to an address on that verified domain, for example `Agent-FAQ <noreply@send.yourdomain.com>`.
- **No domain needed — Brevo with a single verified sender.** Add the admin's email under **Brevo → Senders & IPs → Senders**, enter the verification code sent to that mailbox, and create an API key. Then set `BREVO_API_KEY` and `EMAIL_FROM` to that exact verified address, for example `Agent-FAQ <admin@example.com>`. This also powers "Forgot password?" emails. The free plan allows about 300 sends/day. Deliverability from a free-mail address (like `@gmail.com`) is weaker than a verified domain, so test carefully before relying on it for real users.
- **Alternative — SMTP.** Set `SMTP_HOST`, `SMTP_PORT` (usually `587`), `SMTP_USER`, `SMTP_PASS`, and `SMTP_FROM`. SMTP is only used when both `RESEND_API_KEY` and `BREVO_API_KEY` are empty, and Render Free blocks outbound SMTP ports.

Invitations are sent through the configured verified sender with the inviter's name in the From label and `Reply-To` set to the inviter's account email. Mail providers require sender verification, so the raw From address cannot literally be an arbitrary teammate's personal email address without a verified sender; clicking Reply still goes straight to them.

> [!TIP]
> If email is not configured or delivery fails, the Team page still keeps the pending invitation and shows an amber notice with a **copyable signed invite link** instead of falsely claiming the email was sent.

Password reset links are single-use, expire after 30 minutes, are stored only as hashes, and resetting a password revokes every existing session.

> [!WARNING]
> **Password reset UI is parked for now.** The backend endpoints and reset pages are kept for later, but the login page hides "Forgot password?" and shows a "save your password" reminder on login/signup instead. Direct visits to `/forgot-password` and `/reset-password` redirect to `/login`. Once a verified sender is configured, set `NEXT_PUBLIC_PASSWORD_RESET_ENABLED=true` in Vercel and redeploy to bring the reset UI back.

---

## Step 3 — Start the backend

```bash
npm run dev
```

You should see:

```text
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
    "embeddingModel": "gemini-embedding-001",
    "embeddingDimensions": 768,
    "exists": false,
    "totalFaqs": 0,
    "points": 0,
    "missingEmbeddings": 0,
    "latencyMs": 12
  }
}
```

- `vectorDb.exists: false` means no FAQ has been saved yet. Once you add or import a FAQ, its 768-dimensional Gemini embedding is stored on the FAQ document in MongoDB and `points` increases.
- `vectorDb.status: "uninitialized"` means FAQs exist but none have compatible Gemini embeddings yet — add your Gemini key in **Settings → API Keys** and run `node scripts/backfill-embeddings.js` (see [Troubleshooting](#troubleshooting)).
- `vectorDb.status: "error"` means MongoDB is disconnected or the health query failed. See [Troubleshooting](#troubleshooting).
- `missingEmbeddings` counts FAQs with no embedding or an incompatible dimension (for example vectors from an earlier AI provider); they won't match questions until re-embedded.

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

## Step 5 — Add your Gemini API key

This is the step that switches the AI from off to on. Agent-FAQ is **Gemini-only** and **strictly bring-your-own-key**: each user adds their own Google Gemini API key, and that key handles everything AI-related for that account:

- understanding and matching questions
- writing answers from your FAQs
- generating and comparing FAQ embeddings
- moderating incoming messages
- generating analytics and learning from organizer answers
- drafting FAQs from an event paragraph and seeding starter FAQs

### Free tier, quotas, billing & data use

> [!IMPORTANT]
> Google AI Studio's free tier is real, but it is **not unlimited**. Rate limits and quotas are finite, can change, and are shared across every key in the same Google Cloud project. Agent-FAQ surfaces quota and key failures instead of pretending there is no limit.

- Google AI Studio currently offers a free tier, but its **rate limits and quotas are finite and can change**. Heavy traffic or a busy quota window can temporarily limit requests.
- Limits and billing are tied to the **Google Cloud project** that owns the key, not to individual keys. Creating extra keys in the same project does **not** add quota.
- Usage stays on your own Google account. If billing is enabled on that project, Google may charge it for usage above the free tier — that is your responsibility. Enable billing in your Google Cloud project if you need higher limits.
- Free-tier **data-use terms can differ from paid plans**. Review Google's terms before sending sensitive event or attendee data.
- When Gemini rate-limits, rejects, or fails a request, the app surfaces an actionable error (HTTP 429/502/503 for API calls, or a neutral fallback reply for channel users) instead of claiming there is no limit.

### Getting your key

1. Open [aistudio.google.com/apikey](https://aistudio.google.com/apikey)
2. Click **Create API key** and copy it
3. Keep it private — treat it like a password

### Adding it

When you register an organization, the app walks you to an **"Add your Gemini key"** step. You can skip for now, but **AI stays off** until you add a key: onboarding finishes so you aren't stuck, and **Settings → API Keys** shows what to add.

When you paste a key, the server **verifies it live against Google before saving it**. Invalid keys, restricted keys, temporary outages, and quota/rate-limit failures are reported immediately.

### How your key is handled

- Verified against Google, then encrypted with **AES-256-GCM** before being stored
- Marked `select: false` in the database, so it can't leak into an ordinary query
- **Never sent back to the browser** — not even masked-and-returned
- Decrypted only at the moment of an AI call for that same user

> [!CAUTION]
> There is **no server-wide `GEMINI_API_KEY`, `GOOGLE_API_KEY`, or other shared AI key fallback**. Every AI operation uses the acting user's own saved Gemini key.

### Embeddings & re-embedding existing data

FAQ and unknown-question embeddings use Gemini's `gemini-embedding-001` with **768 dimensions** and task-specific retrieval vectors for documents vs. queries. They are stored on the MongoDB documents and searched with cosine similarity — no separate vector database is required.

Vectors created by an earlier AI provider have a different dimension/model and are **not compatible**. They are ignored for matching and counted as `missingEmbeddings` in `/health` until regenerated. After each event manager has saved their own Gemini key in **Settings → API Keys**, run:

```bash
node scripts/backfill-embeddings.js
```

- Default run re-embeds FAQs and unknown questions that are missing or have incompatible vectors.
- `node scripts/backfill-embeddings.js --all` force-refreshes every stored vector.
- The script uses **each event manager's saved encrypted Gemini key** (it needs `MONGO_URI` and `JWT_SECRET` in your environment to connect and decrypt). It never uses a shared key.
- Documents whose manager has no saved Gemini key are skipped and reported.
- If Gemini returns a rate-limit/quota error, the script stops early with guidance instead of failing every remaining document.

> [!NOTE]
> `seed.js` is a separate one-off developer helper: it may read `GEMINI_API_KEY` from **your shell** when you run it yourself. The live API never reads that variable.

If you previously set `GEMINI_API_KEY` or `GOOGLE_API_KEY` in Render/Vercel, delete them. They are ignored by the running API and keeping them around only makes it look like the server might pay for user traffic.

---

## Connecting channels (Discord & Telegram)

**Live now:** Discord and Telegram. **Coming soon:** Slack and the web widget — both cards appear on the **Integrations** page with a "Coming soon" badge and cannot be connected yet (their backend code stays in the repo for when they ship).

| Channel | Status | How it connects |
|---------|--------|-----------------|
| **Discord** | 🟢 Live | One-click OAuth — pick a server and approve minimal permissions |
| **Telegram** | 🟢 Live | Paste a bot token from @BotFather |
| **Slack** | 🟡 Coming soon | OAuth card is hidden behind "Coming soon" |
| **Web widget** | 🟡 Coming soon | Script-tag embed, hidden behind "Coming soon" |

This is the **Integrations** page in the dashboard. A user clicks **Connect**, approves the provider's own screen (or pastes a Telegram bot token), and lands back on your site with the button showing *Connected*. The page also shows the step-by-step guide (with screenshots) right inside each channel card.

```mermaid
sequenceDiagram
    actor User
    participant UI as Dashboard
    participant API as Agent-FAQ API
    participant Discord

    User->>UI: Click Connect
    UI->>API: POST /api/oauth/discord/connect
    API-->>UI: { authorizeUrl }
    UI->>Discord: Redirect to authorization URL
    User->>Discord: Pick server & approve permissions
    Discord->>API: GET /api/oauth/discord/callback?code=…&state=…
    API->>API: Verify state, swap code for token, encrypt & store, start bot
    API-->>User: 302 → /dashboard/integrations?connected=discord
```

Only **one** redirect, straight to the provider. Nothing is copied around by hand.

### Replies stay in the app they came from

When a message arrives from Discord or Telegram, the reply is sent through **that same platform's adapter only**, back to the **same channel/chat** the message came from:

- **Telegram** message in chat `X` → reply goes to Telegram chat `X`. Never to Discord.
- **Discord** message in channel `Y` → reply goes to Discord channel `Y`. Never to Telegram.
- Human replies from the Live Inbox and "Answer from Organizer" notifications use the same source-platform adapter and destination.
- If the originating platform is disconnected, the reply is not sent to any other platform as a fallback.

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
2. Sign in and **pick the server** where the bot should answer (you need *Manage Server* permission on that server).
3. Click **Authorize** to grant View Channels, Send Messages and Read Message History.
4. You return as **Connected**. Send a question in any channel (or use the channel picker to restrict it) — the reply is posted in that same channel only.

**Telegram**

1. Open Telegram, chat with **@BotFather**, send `/newbot` and follow the prompts.
2. Copy the HTTP API token BotFather gives you (keep it private).
3. Click **Connect** on the Telegram card, paste the token and verify. We check it live against Telegram before saving it.
4. Create a Telegram group for FAQ questions (or use an existing one), then add your bot: **Group → Add Members → search the bot's @username → Add**.
5. Open **@BotFather** again, send `/setprivacy`, choose your bot, and tap **Disable**. With privacy mode on, Telegram only delivers commands and replies to the bot — normal group questions and inline @mentions never reach it.
6. Telegram applies the privacy change when the bot rejoins. **Remove the bot from the group and add it again**, or promote it: **Group Info → Administrators → Add Admin → select your bot**. Admin bots receive every message.
7. Send a normal question in the group **without a command or @mention**. The reply comes back in that same group only. If the bot stays silent, privacy mode is still on or the bot was not re-added/admin — repeat steps 5–6.

> [!IMPORTANT]
> **Why this matters:** Telegram bots have privacy mode enabled by default. With it on, the bot only receives commands explicitly addressed to it and replies to its own messages — plain group questions and inline `@yourbot` mentions are dropped by Telegram before they reach the server. Disabling privacy mode and re-adding the bot (or making it a group admin) is the exact switch that grants read access.

### Setup screenshots

The Integrations page loads these screenshots from `frontend/public/setup/` and hides any that are missing (the text steps remain readable on their own).

| File | What it should show |
|------|---------------------|
| `discord-select-server.png` | Discord authorization page with the "Choose a server" picker |
| `discord-authorize.png` | Discord permissions screen with scopes and the Authorize button |
| `telegram-botfather.png` | Telegram chat with @BotFather after sending `/newbot` |
| `telegram-token.png` | @BotFather's reply containing the HTTP API token (redact the real token) |
| `telegram-chat.png` | Telegram chat with the connected bot answering a question |

### Operator setup: Discord (one-time)

1. Go to the [Discord Developer Portal](https://discord.com/developers/applications) → **New Application** (or select the existing Agent-FAQ app).
2. **OAuth2** → **Redirects** → add the **exact** callback URL, e.g. `https://agent-faq.onrender.com/api/oauth/discord/callback` (locally: `http://localhost:4000/api/oauth/discord/callback`). No trailing slash, no `www`, same `http`/`https` scheme as the backend. An unregistered URL is what produces Discord's **Invalid OAuth2 redirect_uri** error.
3. **Bot** → enable **Message Content Intent** (the adapter requests `MessageContent`).
4. **Bot** → **Reset Token** → copy the token into the backend environment as `DISCORD_TOKEN`.
5. **OAuth2** → copy the **Client ID** and **Client Secret** into `DISCORD_CLIENT_ID` / `DISCORD_CLIENT_SECRET`.
6. Restart/redeploy the API. The Integrations card shows the exact Redirect URL to copy if anything is missing.

The app requests `bot applications.commands guilds` with minimal permissions `68608` (View Channels, Send Messages, Read Message History) — never Administrator and never the user's identity (`identify`/`email`). `guilds` is what puts the request into Discord's full authorization-code flow: a bot-only link with `response_type=code` and `redirect_uri` is rejected by Discord as an invalid OAuth request.

> [!NOTE]
> Discord OAuth only installs the bot and tells the backend which server was chosen; Discord does not return a bot token from OAuth. That is why the operator's one shared `DISCORD_TOKEN` is required, and why every event connected to a different server shares one gateway connection while messages are strictly routed by guild id. Connecting the same Discord server to two events is rejected.

### Operator setup: Telegram

Telegram needs **no server credentials**. Every user creates their own bot via **@BotFather** and pastes the token into the dashboard dialog; the backend verifies it with `getMe`, encrypts it, and starts long-polling immediately. `TELEGRAM_BOT_TOKEN` is only a legacy fallback and isn't needed.

### Channel allow-lists (optional)

After a channel is connected, you can restrict where the bot answers:

- **Discord:** use **All channels / Channels (n)** on the card to pick channels.
- **Telegram:** save chat IDs through `PUT /api/events/:eventId/integrations/telegram/channels` (e.g. `-1001234567890`).

An empty list means **all channels/chats** the bot can see. Changes restart the adapter immediately.

### Importing FAQs you already wrote

Once **Discord** is connected, **Import FAQs** pulls in questions you've already answered there. A *pinned message with a reply* becomes one FAQ: the pin is the question, the first reply is the answer.

> [!NOTE]
> **Telegram can't do this.** The Telegram Bot API gives bots no access to chat history — there is nothing to read. Slack import is coming later with Slack itself.

---

## Understanding the ports

Two servers run at once, so they use different ports:

| Port | What's on it | Start it with |
|------|--------------|---------------|
| **3000** | The website you look at | `cd frontend && npm run dev` |
| **4000** | The API the website talks to | `npm run dev` |

> [!WARNING]
> Running both on `3000` is the single most common setup mistake — the second one fails to start, and the first ends up calling itself.

If you change one port, change it in three places:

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

- **`uninitialized`** means FAQs exist in MongoDB but none have compatible 768-dimensional Gemini embeddings. The event manager needs to save their own Gemini key in **Settings → API Keys**, then from the backend directory (with `MONGO_URI` and `JWT_SECRET` available):

  ```bash
  node scripts/backfill-embeddings.js
  ```

  The script decrypts each event manager's stored key and ignores any FAQ whose manager has not saved one yet. Use `--all` to force-refresh every vector.

### The AI answers everything with "I couldn't find a verified answer"

The bot found no FAQ above your threshold. In order of likelihood:

1. **No Gemini key saved** — check **Settings → API Keys**. AI stays off until a key is added.
2. **Gemini rejected the key or hit a limit** — an invalid key returns a 502-style error; rate limits/quota return a 429-style error with Google Cloud project guidance. Re-enter a valid key or wait / review your Google project's limits and billing.
3. **Your FAQs have missing or incompatible embeddings** — this happens when FAQs were created without a key or carry vectors from an earlier AI provider (a different dimension, commonly 1024). Check `missingEmbeddings` in `/health`, then save a Gemini key and regenerate them:

   ```bash
   node scripts/backfill-embeddings.js
   ```

4. **Your threshold is too high** — lower it in Settings.

### Discord says "Invalid OAuth" / "Invalid OAuth2 redirect_uri"

1. **Register the exact callback URL** in the [Discord Developer Portal](https://discord.com/developers/applications) → your app → **OAuth2 → Redirects**. Copy it from the Discord card on the **Integrations** page (for production it should be `https://agent-faq.onrender.com/api/oauth/discord/callback`) — exact scheme, host, path, and no trailing slash.
2. **Use the same app's credentials** for `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET`, and `DISCORD_TOKEN` on Render, then save/redeploy the backend.
3. **Refresh the deployed frontend.** Old cached links used a bot-only scope with `response_type=code` and were rejected by Discord. The current link includes `scope=bot%20applications.commands%20guilds`; make sure the console/network request shows `guilds` and `%20` separators.
4. Click **Connect** again from the Integrations card. It navigates in the current tab — no popup/new tab is opened by the app.

### Discord connects but stays "Saved — not running"

- `DISCORD_TOKEN` is missing or invalid on the backend. Copy the Bot token again from **Discord Developer Portal → Bot → Reset Token** into Render and redeploy.
- **Message Content Intent** is disabled under the app's **Bot** tab.
- The Discord server is already connected to another event; disconnect it there first (one event per server keeps replies strictly scoped).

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

Starter FAQ generation calls Gemini with the event manager's saved key. It runs in the background and does not block event creation. If no Gemini key is saved, starter FAQs are skipped (no generic FAQs are invented), the event is still created, and AI stays off until a key is added. Rate-limit/quota failures are logged and surfaced as actionable errors; you can still add FAQs manually and re-embed later. After creation, use **Knowledge Base → Smart FAQ builder** to draft or update FAQs from a new paragraph. Drafting only previews changes until you click **Add to Knowledge Base**, and you can reach the builder from an event card's **Draft FAQs** button.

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
DISCORD_TOKEN=<Discord Developer Portal → Bot → Reset Token → copy>

# No AI keys here on purpose. Every user brings their own Google Gemini key.
# Never add GEMINI_API_KEY or GOOGLE_API_KEY to this server.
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

The frontend also needs `NEXT_PUBLIC_API_URL=https://your-api.onrender.com` (Vercel → Project Settings → Environment Variables; redeploy after changing it, since `NEXT_PUBLIC_*` values are baked in at build time). Password reset UI is parked by default; set `NEXT_PUBLIC_PASSWORD_RESET_ENABLED=true` later when email delivery is ready.

> [!IMPORTANT]
> Set `CORS_ORIGINS` to your **frontend** URL (no trailing slash). This is the most common production misconfiguration, and it presents as "every API call fails in the browser but works in curl".

### Deployed channel checklist

1. Deploy the backend to Render (or wherever) and note its public URL, e.g. `https://agent-faq-api.onrender.com`.
2. Deploy the frontend to Vercel with `NEXT_PUBLIC_API_URL` pointing at that backend URL.
3. Backend env: set `CORS_ORIGINS` and `FRONTEND_URL` to your Vercel URL, plus `MONGO_URI`, `JWT_SECRET`, and `REDIS_URL`. FAQ embeddings are stored in MongoDB, so there is no separate vector database to configure.
4. **Discord (one-time operator step):**
   - Discord Developer Portal → your app → **OAuth2 → Redirects** → add the exact backend callback URL, e.g. `https://agent-faq.onrender.com/api/oauth/discord/callback` (the card on the Integrations page also shows a copy button).
   - **Bot → Message Content Intent** → enable.
   - **Bot → Reset Token** → put the token in Render as `DISCORD_TOKEN`.
   - Render env → add `DISCORD_CLIENT_ID` and `DISCORD_CLIENT_SECRET` → save/redeploy.
   - Open your deployed app → **Integrations**. The Discord card should show the normal **Connect** button (if anything is missing it shows "Server setup needed" with the exact env names and redirect URL to copy).
5. **Telegram:** no server env needed. Users click Connect and paste their @BotFather token in the dialog.
6. `SLACK_CLIENT_ID`, `SLACK_CLIENT_SECRET`, `SLACK_SIGNING_SECRET`, and the web widget need **nothing** right now — both are marked "Coming soon" in the UI.

> [!TIP]
> **MongoDB Atlas:** allow Render's outbound IPs (or `0.0.0.0/0` for testing) in Atlas → Network Access, and use a dedicated database name in `MONGO_URI`.
> **Render port:** Render supplies `PORT` automatically; if you use the included [`render.yaml`](./render.yaml), it sets `PORT=10000` and `healthCheckPath: /health`.

### Everything with Docker

```bash
docker compose up -d --build
```

The website is then on **http://localhost**.

---

## Project layout

```text
Agent-FAQ/
├── adapters/          Channel bots (Discord + Telegram live; Slack kept for "coming soon")
├── config/            Environment validation, Swagger
├── frontend/          Next.js dashboard
├── libs/              Shared clients (DB, Redis, sessions)
├── middleware/        Auth, validation, error handling
├── models/            MongoDB schemas
├── routes/            API endpoints
├── scripts/
│   └── backfill-embeddings.js  Re-embed existing FAQs + unknown questions
├── services/
│   ├── ai.js          Shared Gemini FAQ drafting + event-intro helpers
│   ├── embedding.js   768-dim Gemini vector generation + normalization
│   ├── gemini.js      Per-user Gemini chat model + friendly error mapping
│   ├── geminiKey.js   Encrypted per-user Gemini key verification/storage
│   ├── langgraph/     The four AI agents
│   └── vectorStore.js MongoDB FAQ embedding search + health
├── utils/             Logger, crypto, helpers, question normalization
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

> Connecting uses a browser redirect, so `eventId` goes in the **body** — not the path. Only status reads are nested under the event.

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

`:platform` is `discord` and `telegram` in the UI today; `slack` routes remain in the backend for the upcoming Slack launch. Import endpoints only work for Discord today. Web widget routes (`/api/widget/...`) also remain in the backend but are hidden behind "Coming soon".

### FAQs

> FAQs live under `/api/faqs` and are scoped by an `eventId` — **not** nested under `/api/events/:id/faqs`.

| Method | Path | Purpose |
|--------|------|---------|
| GET | `/api/faqs?eventId=...` | List an event's FAQs |
| POST | `/api/faqs` | Create a FAQ |
| POST | `/api/faqs/bulk` | Add several FAQs at once (used by the Smart FAQ builder); skips duplicate questions |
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
| POST | `/api/ai/faq-drafts` | Draft FAQs from an event paragraph with the user's Gemini key (not saved until added) |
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
| `node scripts/backfill-embeddings.js` | Regenerate embeddings for existing FAQs and unknown questions |
| `docker compose up -d` | Start MongoDB and Redis |

> If Jest hangs in your environment, run `npm test -- --runInBand --forceExit`.

---

## Known limitations

- **Slack and the web widget are coming soon** — both appear as "Coming soon" on the Integrations page and cannot be connected right now. Discord and Telegram are live.
- **Telegram FAQ import** — Telegram bots get no access to chat history through the Bot API, so there is nothing to import. Add Telegram FAQs by hand.
- **Telegram needs a token, not a click** — unlike Discord, Telegram offers no bot OAuth screen, so connecting it means pasting a token from @BotFather. This is a Telegram limitation, not a design choice.
- **One provider app for Discord** — the Discord OAuth app is configured once by the operator via `DISCORD_CLIENT_ID` / `DISCORD_CLIENT_SECRET`, plus the shared Bot token as `DISCORD_TOKEN`; users then connect their own servers with one click. Each event stores the guild id from OAuth, shares one gateway connection, and only answers messages from its own guild/channel.
- **Safari and session cookies** — cross-site refresh cookies can be blocked by Safari's ITP. Chrome, Firefox, and Edge are unaffected. Affected users just sign in again.
- **Single-process OAuth state** — the one-time connection tokens are held in memory, so a server restart mid-connection (or running more than one API instance) invalidates a flow already in progress. Users just click Connect again.

---

## License

MIT — see [LICENSE](./LICENSE).

<div align="center">
  <sub>Built by <a href="https://github.com/DakshN07">Daksh Nayak</a> and <a href="https://github.com/AyushBurde">Ayush Burde</a>.</sub>
  <br />
  <sub>For event teams who would rather answer the same question zero times.</sub>
</div>
