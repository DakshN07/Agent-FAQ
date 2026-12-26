const { Client, GatewayIntentBits } = require('discord.js');
const BaseAdapter = require('./BaseAdapter');

/**
 * One gateway connection per bot token, shared by every event using it.
 *
 * Discord OAuth installs the operator's bot into a server but never returns a
 * bot token. All events therefore share the same bot token
 * (`DISCORD_TOKEN`), and each event owns one guild (`credentials.guildId`).
 * Logging in once per event would duplicate gateway sessions and could let a
 * message be answered by the wrong event; instead each adapter registers a
 * guild-scoped handler on this shared client.
 */
const sharedClients = new Map();

function getSharedClient(token) {
    let entry = sharedClients.get(token);
    if (entry) return entry;

    const client = new Client({
        intents: [
            GatewayIntentBits.Guilds,
            GatewayIntentBits.GuildMessages,
            GatewayIntentBits.MessageContent,
            GatewayIntentBits.DirectMessages,
        ],
        partials: ['CHANNEL'],
    });

    entry = { client, token, handlers: new Set(), loginPromise: null, ready: false };
    sharedClients.set(token, entry);

    client.on('error', (err) => {
        console.error(`[Discord] Gateway error: ${err?.message || err}`);
    });
    client.on('shardDisconnect', (event, id) => {
        console.warn(`[Discord] Shard ${id} disconnected (${event?.code ?? 'unknown'}).`);
    });
    client.on('shardReconnecting', (id) => {
        console.log(`[Discord] Shard ${id} reconnecting...`);
    });
    client.on('messageCreate', async (message) => {
        if (!message || message.author?.bot) return;

        // Snapshot so a handler unregistering mid-dispatch cannot break the loop.
        for (const handler of Array.from(entry.handlers)) {
            try {
                await handler(message);
            } catch (err) {
                console.error(`[Discord] Message handler error: ${err?.message || err}`);
            }
        }
    });

    return entry;
}

async function ensureSharedClient(token) {
    const entry = getSharedClient(token);
    if (entry.ready) return entry;

    if (!entry.loginPromise) {
        entry.loginPromise = entry.client
            .login(token)
            .then(() => {
                entry.ready = true;
                console.log(`[Discord] Bot Online as ${entry.client.user?.tag || 'unknown'}.`);
                return entry;
            })
            .catch((err) => {
                entry.loginPromise = null;
                if (sharedClients.get(token) === entry) sharedClients.delete(token);
                try {
                    entry.client.destroy();
                } catch {
                    /* already destroyed */
                }
                throw err;
            });
    }

    return entry.loginPromise;
}

class DiscordAdapter extends BaseAdapter {
    constructor(eventId, config, credentials, onMessageReceive) {
        super(eventId, config, credentials);
        // onMessageReceive is a callback: async (normalizedMessage) => {}
        this.onMessageReceive = onMessageReceive;
        this.client = null;
        this.running = false;
        this.runtimeError = null;
        this._entry = null;
        this._handler = null;
    }

    async init() {
        try {
            // The Gateway token is always the operator's bot token. Older saved
            // connections may still hold an expiring OAuth access token, so
            // prefer the env token when present.
            const botToken = process.env.DISCORD_TOKEN || this.credentials?.token;
            if (!botToken) {
                throw new Error('No Discord bot token available for this connection');
            }

            const expectedGuildId = this.credentials?.guildId
                ? String(this.credentials.guildId)
                : null;
            if (!expectedGuildId) {
                throw new Error(
                    'This Discord connection is missing its server id. Click Reconnect and choose your server again.'
                );
            }

            const allowed = Array.isArray(this.config?.allowedChannelIds)
                ? this.config.allowedChannelIds
                : [];

            const handler = async (message) => {
                // Strict per-event tenant boundary: only messages from the
                // guild this event connected are handled here.
                const incomingGuildId = message.guild?.id ? String(message.guild.id) : null;
                if (incomingGuildId !== expectedGuildId) return;

                // If the dashboard selected specific channels, only answer there.
                if (allowed.length > 0 && !allowed.includes(message.channel?.id)) return;

                const text = typeof message.content === 'string' ? message.content.trim() : '';
                if (!text) return;

                const normalizedMsg = {
                    eventId: this.eventId,
                    sourcePlatform: 'discord',
                    channelId: message.channel.id,
                    userId: message.author.id,
                    text,
                    originalPayload: message,
                    guildId: expectedGuildId,
                    isDM: false,
                };

                if (this.onMessageReceive) {
                    await this.onMessageReceive(normalizedMsg);
                }
            };

            const entry = await ensureSharedClient(botToken);
            entry.handlers.add(handler);

            this._entry = entry;
            this._handler = handler;
            this.client = entry.client;
            this.running = true;
            this.runtimeError = null;
        } catch (err) {
            this.running = false;
            this.runtimeError = err.message;
            console.error(`[Event ${this.eventId}] Failed to init Discord config: ${err.message}`);
            throw err;
        }
    }

    async destroy() {
        const entry = this._entry;
        if (entry && this._handler) {
            entry.handlers.delete(this._handler);
            if (entry.handlers.size === 0) {
                if (sharedClients.get(entry.token) === entry) {
                    sharedClients.delete(entry.token);
                }
                try {
                    await entry.client.destroy();
                } catch {
                    /* already destroyed */
                }
            }
        }

        this._entry = null;
        this._handler = null;
        this.client = null;
        this.running = false;
        console.log(`[Event ${this.eventId}] Discord Client Destroyed.`);
    }

    async sendMessage(destinationId, text) {
        try {
            if (!this.client) return;
            // destinationId could be channelId or userId
            const channel = await this.client.channels.fetch(destinationId);
            if (channel) {
                await channel.send(text);
            } else {
                const user = await this.client.users.fetch(destinationId);
                if (user) {
                    await user.send(text);
                }
            }
        } catch (err) {
            this.runtimeError = `Discord send failed: ${err.message}`;
            console.error(`[Event ${this.eventId}] Discord send error: ${err.message}`);
        }
    }

    parseWebhook() {
        // Discord is connected through the gateway; webhooks are not used.
        return null;
    }
}

module.exports = DiscordAdapter;
