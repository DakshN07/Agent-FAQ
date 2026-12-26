const { Telegraf } = require('telegraf');
const BaseAdapter = require('./BaseAdapter');

class TelegramAdapter extends BaseAdapter {
    constructor(eventId, config, credentials, onMessageReceive) {
        super(eventId, config, credentials);
        // credentials.token is the Telegram Bot Token (e.g. 123456:ABC-DEF1234ghIkl-zyx57W2v1u123ew11)
        this.onMessageReceive = onMessageReceive;
        this.bot = null;
        this.running = false;
        this.runtimeError = null;
        this.privacyModeEnabled = null;
        this.stopping = false;
        this._launchPromise = null;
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
            // Telegraf's launch() only resolves when polling stops, so await the
            // readiness checks ourselves. This guarantees a bad token, network
            // failure, or webhook conflict is surfaced at connect time instead of
            // logging a misleading "Bot Online" while polling never started.
            const me = await this.bot.telegram.getMe();
            this.bot.botInfo = me;
            this.privacyModeEnabled = me?.can_read_all_group_messages === false;
            await this.bot.telegram.deleteWebhook({ drop_pending_updates: false });

            this.stopping = false;
            this.runtimeError = null;
            this.running = true;

            this._launchPromise = this.bot.launch();
            this._launchPromise.catch((err) => {
                this.running = false;
                if (this.stopping) return;
                const detail = err?.message || String(err);
                this.runtimeError = `Telegram polling stopped: ${detail}`;
                console.error(`[Event ${this.eventId}] Telegram polling stopped: ${detail}`);
            });

            console.log(`[Event ${this.eventId}] Telegram Bot Online.`);

            // Enable graceful stop
            process.once('SIGINT', () => { if (this.bot) this.bot.stop('SIGINT') });
            process.once('SIGTERM', () => { if (this.bot) this.bot.stop('SIGTERM') });

        } catch (err) {
            this.running = false;
            this.runtimeError = err?.message || String(err);
            console.error(`[Event ${this.eventId}] Failed to init Telegram config: ${err.message}`);
            throw err;
        }
    }

    async destroy() {
        this.stopping = true;
        this.running = false;
        if (!this.bot) return;

        const bot = this.bot;
        const launchPromise = this._launchPromise;
        this.bot = null;
        this._launchPromise = null;
        let stopped = false;
        try {
            bot.stop('Shutdown');
            stopped = true;
        } catch (err) {
            // Stopping before launch reached the polling phase is harmless.
            if (!/not running/i.test(err.message)) {
                console.error(`[Event ${this.eventId}] Telegram stop error: ${err.message}`);
            }
        }
        // Let polling finish its offset sync before a reconnect starts a new
        // long-poll loop with the same token.
        if (stopped && launchPromise) {
            await launchPromise.catch(() => {});
        }
        console.log(`[Event ${this.eventId}] Telegram Client Destroyed.`);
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
        // Telegraf handles webhooks internally if we use bot.handleUpdate(payload).
        // For now, launch() uses long-polling which is simpler to set up without exposing a public URL.
        return null;
    }
}

module.exports = TelegramAdapter;
