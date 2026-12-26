const { Telegraf } = require('telegraf');
const BaseAdapter = require('./BaseAdapter');

/** Sleep that wakes immediately when the polling AbortSignal fires. */
function sleep(ms, signal) {
    return new Promise((resolve) => {
        if (signal?.aborted) return resolve();
        let timer;
        const finish = () => {
            if (timer) clearTimeout(timer);
            signal?.removeEventListener?.('abort', finish);
            resolve();
        };
        timer = setTimeout(finish, ms);
        signal?.addEventListener?.('abort', finish, { once: true });
    });
}

class TelegramAdapter extends BaseAdapter {
    constructor(eventId, config, credentials, onMessageReceive) {
        super(eventId, config, credentials);
        // credentials.token is the Telegram Bot Token (e.g. 123456:ABC-DEF1234ghIkl-zyx57W2v1u123ew11)
        this.onMessageReceive = onMessageReceive;
        this.bot = null;
        this.running = false;
        this.runtimeError = null;
        this.privacyModeEnabled = null;
        this.lastPollAt = null;
        this.lastUpdateAt = null;
        this.stopping = false;
        this._pollAbort = null;
        this._pollPromise = null;
        this._offset = 0;
    }

    async init() {
        this.bot = new Telegraf(this.credentials.token);

        this.bot.on('message', async (ctx) => {
            // Ignore messages without text (like stickers, photos, unless we support them later)
            if (!ctx.message || !ctx.message.text) return;

            // Ignore commands for now (messages starting with /)
            if (ctx.message.text.startsWith('/')) return;

            // Optional chat allow-list configured from the dashboard.
            const chatId = ctx.chat.id.toString();
            const allowed = Array.isArray(this.config?.allowedChannelIds)
                ? this.config.allowedChannelIds
                : [];
            if (allowed.length > 0 && !allowed.includes(chatId)) return;

            const normalizedMsg = {
                eventId: this.eventId,
                sourcePlatform: 'telegram',
                // Telegram uses chatId to send messages back
                channelId: chatId,
                userId: ctx.from.id.toString(),
                text: ctx.message.text.trim(),
                originalPayload: ctx.message
            };

            if (this.onMessageReceive) {
                await this.onMessageReceive(normalizedMsg);
            }
        });

        // Handler failures are logged instead of becoming unhandled rejections.
        this.bot.catch((err, ctx) => {
            const detail = err?.message || String(err);
            this.runtimeError = `Telegram handler failed: ${detail}`;
            console.error(`[Event ${this.eventId}] Telegram handler error: ${detail}`);
            if (ctx?.chat?.id) {
                this.sendMessage(String(ctx.chat.id), 'Sorry, something went wrong while processing that message.')
                    .catch(() => {});
            }
        });

        try {
            // Validate the token and clear any stale webhook before reporting
            // online. The polling loop below is our own (rather than Telegraf's
            // launch()) so network errors, Telegram 409 conflicts and 429
            // throttling are visible in logs and in the dashboard status.
            const me = await this.bot.telegram.getMe();
            this.bot.botInfo = me;
            this.privacyModeEnabled = me?.can_read_all_group_messages === false;
            await this.bot.telegram.deleteWebhook({ drop_pending_updates: false });

            this.stopping = false;
            this.runtimeError = null;
            this._offset = 0;
            this.lastPollAt = null;
            this.lastUpdateAt = null;
            this.running = true;

            this._pollAbort = new AbortController();
            this._pollPromise = this._pollLoop(this._pollAbort.signal);
            this._pollPromise.catch((err) => {
                if (this.stopping) return;
                this.running = false;
                const detail = err?.message || String(err);
                this.runtimeError = `Telegram polling stopped: ${detail}`;
                console.error(`[Event ${this.eventId}] Telegram polling stopped: ${detail}`);
            });

            console.log(`[Event ${this.eventId}] Telegram Bot Online (@${me?.username || 'unknown'}).`);
        } catch (err) {
            this.running = false;
            this.runtimeError = err?.message || String(err);
            console.error(`[Event ${this.eventId}] Failed to init Telegram config: ${err.message}`);
            throw err;
        }
    }

    /**
     * Long-poll Telegram directly so every outcome is observable.
     *
     * Telegraf's built-in launch() hides FetchError retries and only rejects on
     * a few errors, which made a dead poller look identical to a working one.
     */
    async _pollLoop(signal) {
        let backoffMs = 1000;

        while (!signal.aborted) {
            try {
                this.lastPollAt = new Date();
                const updates = await this.bot.telegram.callApi(
                    'getUpdates',
                    {
                        timeout: 25,
                        offset: this._offset,
                        allowed_updates: ['message', 'edited_message'],
                    },
                    { signal }
                );

                backoffMs = 1000;
                if (
                    this.runtimeError &&
                    (this.runtimeError.startsWith('Telegram poll failed') ||
                        this.runtimeError.startsWith('Telegram rate-limited'))
                ) {
                    this.runtimeError = null;
                }

                if (Array.isArray(updates) && updates.length > 0) {
                    const last = updates[updates.length - 1];
                    if (typeof last?.update_id === 'number') {
                        this._offset = last.update_id + 1;
                    }
                    this.lastUpdateAt = new Date();
                    console.log(
                        `[Event ${this.eventId}] Telegram received ${updates.length} update(s).`
                    );

                    await Promise.all(
                        updates.map(async (update) => {
                            try {
                                await this.bot.handleUpdate(update);
                            } catch (err) {
                                const detail = err?.message || String(err);
                                console.error(
                                    `[Event ${this.eventId}] Telegram update handling error: ${detail}`
                                );
                            }
                        })
                    );
                }
            } catch (err) {
                if (signal.aborted || this.stopping) return;

                const code = err?.code ?? err?.response?.error_code;
                const detail = err?.description || err?.message || String(err);

                // Bad token (401) or another poller/webhook conflict (409) is
                // fatal until the user reconnects — stop and surface it.
                if (code === 401 || code === 409) {
                    throw new Error(`${code}: ${detail}`);
                }

                if (code === 429) {
                    const retryAfter = Math.min(
                        Math.max(
                            Number(
                                err?.parameters?.retry_after ??
                                    err?.response?.parameters?.retry_after ??
                                    5
                            ),
                            1
                        ),
                        60
                    );
                    this.runtimeError = `Telegram rate-limited by API; retrying in ${retryAfter}s`;
                    console.error(
                        `[Event ${this.eventId}] Telegram API rate limit hit; retrying in ${retryAfter}s.`
                    );
                    await sleep(retryAfter * 1000, signal);
                    continue;
                }

                // Any transient network / 5xx error: log loudly, show in the
                // dashboard, and keep retrying with exponential backoff.
                this.runtimeError = `Telegram poll failed: ${detail}`;
                console.error(
                    `[Event ${this.eventId}] Telegram poll error: ${detail}; retrying in ${backoffMs}ms.`
                );
                await sleep(backoffMs, signal);
                backoffMs = Math.min(backoffMs * 2, 30000);
            }
        }
    }

    async destroy() {
        this.stopping = true;
        this.running = false;

        if (this._pollAbort) {
            this._pollAbort.abort();
            this._pollAbort = null;
        }
        const pollPromise = this._pollPromise;
        this._pollPromise = null;
        if (pollPromise) {
            await pollPromise.catch(() => {});
        }

        if (this.bot) {
            this.bot = null;
            console.log(`[Event ${this.eventId}] Telegram Client Destroyed.`);
        }
    }

    async sendMessage(destinationId, text) {
        try {
            if (this.bot) {
                // destinationId corresponds to Telegram chatId
                await this.bot.telegram.sendMessage(destinationId, text);
            }
        } catch (err) {
            console.error(`[Event ${this.eventId}] Telegram send error: ${err.message}`);
        }
    }

    parseWebhook(payload) {
        // Telegram is connected through long polling; webhooks are not used.
        return null;
    }
}

module.exports = TelegramAdapter;
