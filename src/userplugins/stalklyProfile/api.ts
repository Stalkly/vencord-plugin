/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Stalkly and Vencord contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

export const STALKLY_ORIGIN = "https://stalkly.app";
const API_BASE = `${STALKLY_ORIGIN}/api/public/v1`;
const CACHE_TTL_MS = 60_000;

export type StalklyRange = "day" | "week" | "month" | "all";

export interface StalklyBadge {
    id: string;
    icon?: string;
    description: string;
}

export interface StalklyGuildStats {
    id: string;
    name: string;
    icon_url?: string;
    members?: number;
    nick?: string;
    messages: number;
    voice_seconds: number;
    voice_text: string;
}

export interface StalklyStats {
    messages: number;
    voice_seconds: number;
    voice_text: string;
    rank: number;
    level: number;
    xp: number;
    xp_next: number;
    streak: number;
    active_days: number;
    views: number;
    hourly: number[];
}

export interface StalklyUser {
    id: string;
    name: string;
    handle: string;
    profile_url?: string;
    avatar_url?: string;
    banner_url?: string;
    accent_color?: number;
    decoration_url?: string;
    status?: string;
    online?: boolean;
    devices?: Record<string, string>;
    badges: StalklyBadge[];
    clan?: { tag: string; guild_id: string; badge_url?: string; };
    connections?: { type: string; name: string; url?: string; verified: boolean; }[];
    bio?: string;
    pronouns?: string;
    created_at?: string | null;
    first_seen?: string | null;
    last_seen: string | null;
    stats: StalklyStats;
    guild_count: number;
    guilds: StalklyGuildStats[];
    hidden_tabs: string[];
    scope: { type: "global" | "guild"; guild_id?: string; };
}

export interface StalklyVoiceChannel {
    channel_id: string;
    name: string;
    guild_id: string;
    guild_name: string;
    guild_icon?: string;
    sessions: number;
    share: number;
    seconds: number;
}

export interface StalklyVoiceContact {
    user_id: string;
    name: string;
    handle: string;
    avatar?: string;
    count: number;
    sessions: number;
    total_seconds: number;
    avg_seconds: number;
    guild_id: string;
    guild_name: string;
    guild_icon?: string;
}

export interface StalklyVoiceTab {
    user_id: string;
    range: StalklyRange;
    total_sessions: number;
    total_seconds: number;
    top_channels: StalklyVoiceChannel[];
    contacts: StalklyVoiceContact[];
}

export interface StalklyMessageChannel {
    channel_id: string;
    name: string;
    guild_id: string;
    guild_name: string;
    guild_icon?: string;
    count: number;
    share: number;
}

export interface StalklyMessageContact {
    user_id: string;
    name: string;
    handle: string;
    avatar?: string;
    count: number;
    guild_id: string;
    guild_name: string;
    guild_icon?: string;
}

export interface StalklyMessageTab {
    user_id: string;
    range: StalklyRange;
    top_channels: StalklyMessageChannel[];
    contacts: StalklyMessageContact[];
}

export interface StalklyActivityEvent {
    id: string;
    type: string;
    timestamp: string;
    guild_id?: string;
    guild_name?: string;
    channel_id?: string;
    channel_name?: string;
    duration_seconds?: number;
    voice_count?: number;
    voice_members?: unknown[];
    message_id?: string;
    reply?: { author_id?: string; author_name?: string; author_avatar?: string; };
    client_status?: string;
    from_channel_id?: string;
    from_channel_name?: string;
    activity?: {
        name: string;
        details?: string;
        state?: string;
        url?: string;
        started_at: string;
        ended_at?: string;
    };
}

export interface StalklyActivityPage {
    user_id: string;
    limit: number;
    count: number;
    events: StalklyActivityEvent[];
}

export interface StalklyDistribution {
    user_id: string;
    days: number;
    msgs_hourly: number[];
    voice_hourly: number[];
    msgs_weekly: number[];
    voice_weekly: number[];
}

export interface StalklyPresence {
    user_id: string;
    name: string;
    avatar_url: string;
    status: string;
    online: boolean;
    devices: Record<string, string>;
    activities: {
        type: number;
        name: string;
        details?: string;
        state?: string;
        large_image_url?: string;
        large_text?: string;
        start?: number;
        end?: number;
    }[];
    spotify: {
        song: string;
        artist: string;
        album?: string;
        album_art_url?: string;
        start?: number;
        end?: number;
    } | null;
}

interface StalklyPresenceSnapshot extends StalklyPresence {
    stream_url?: string;
    stream_expires_at?: string;
}

interface StalklyPunishmentPage {
    user_id?: string;
    total: number;
    count: number;
    limit: number;
    offset: number;
    punishments: {
        id: number;
        guild_id: string;
        guild_name?: string;
        user_id: string;
        type: string;
        reason?: string;
        moderator_id?: string;
        moderator_name?: string;
        created_at: string;
        expires_at?: string;
        expired?: boolean;
        source: "gateway" | "api";
        issuer_user_id?: string;
        external_id?: string;
    }[];
}

export class StalklyApiError extends Error {
    constructor(public status: number, public code?: string, public retryAt?: number) {
        super(code ?? `HTTP ${status}`);
        this.name = "StalklyApiError";
    }
}

export interface StalklyKeyInfo {
    tier: "free" | "premium" | "partner" | "admin";
    usage: { minute_remaining: number | null; day_remaining: number | null; };
}

function createSession(key: string) {
    return {
        key,
        cache: new Map<string, { expires: number; request: Promise<unknown>; }>(),
        cooldown: undefined as StalklyApiError | undefined
    };
}

let session = createSession("");

function cdnUrl(kind: "avatars" | "icons", id: string, hash: string | undefined, size: number): string | undefined {
    if (!hash) return undefined;
    const ext = hash.startsWith("a_") ? "gif" : "png";
    return `https://cdn.discordapp.com/${kind}/${id}/${hash}.${ext}?size=${size}`;
}

export const cdnAvatarUrl = (userId: string, hash?: string) => cdnUrl("avatars", userId, hash, 64);
export const cdnGuildIconUrl = (guildId: string, hash?: string) => cdnUrl("icons", guildId, hash, 32);

async function apiFetch<T>(current: typeof session, url: URL): Promise<T> {
    const res = await fetch(url, {
        headers: { Authorization: `Bearer ${current.key}` },
        credentials: "omit",
        redirect: "error",
        cache: "no-store",
        signal: AbortSignal.timeout(12_000)
    });

    if (!res.ok) {
        let code: string | undefined;
        try {
            const body = await res.json();
            code = body?.reason ?? body?.code;
        } catch { }
        const retryAfter = res.headers.get("Retry-After");
        const retryAt = retryAfter && /^\d+$/.test(retryAfter)
            ? Date.now() + Number(retryAfter) * 1000
            : undefined;
        const error = new StalklyApiError(res.status, code, retryAt);
        if ((res.status === 429 || res.status === 503) && (retryAt ?? 0) > (current.cooldown?.retryAt ?? 0)) {
            current.cooldown = error;
        }
        throw error;
    }

    return res.json();
}

async function cachedFetch<T>(
    key: string,
    path: string,
    params?: Record<string, string | null>
): Promise<T> {
    if (key !== session.key) session = createSession(key);
    if (!key) throw new StalklyApiError(0, "missing_key");

    const current = session;
    const { cache } = current;
    const url = new URL(`${API_BASE}${path}`);
    for (const [name, value] of Object.entries(params ?? {})) {
        if (value != null) url.searchParams.set(name, value);
    }

    const cacheKey = url.href;
    const now = Date.now();
    for (const [entryKey, entry] of cache) {
        if (entry.expires <= now) cache.delete(entryKey);
    }
    const cached = cache.get(cacheKey);
    if (cached) return cached.request as Promise<T>;
    if ((current.cooldown?.retryAt ?? 0) > now) throw current.cooldown;

    const request = apiFetch<T>(current, url).then(data => {
        if (path === "/me" || path.endsWith("/presence")) {
            cache.delete(cacheKey);
        } else {
            cache.set(cacheKey, { request, expires: Date.now() + CACHE_TTL_MS });
        }
        return data;
    }, error => {
        cache.delete(cacheKey);
        if (error instanceof StalklyApiError && [403, 404].includes(error.status)) {
            cache.set(cacheKey, { request, expires: Date.now() + CACHE_TTL_MS });
        }
        throw error;
    });
    cache.set(cacheKey, { request, expires: Infinity });
    return request;
}

export function getKeyInfo(key: string) {
    return cachedFetch<StalklyKeyInfo>(key, "/me");
}

export function clearStalklySession() {
    session = createSession("");
}

export function getStalklyProfile(key: string, userId: string, guildId: string | null) {
    return cachedFetch<StalklyUser>(key, `/users/${userId}`, { guild: guildId });
}

export function getVoiceTab(key: string, userId: string, range: StalklyRange) {
    return cachedFetch<StalklyVoiceTab>(key, `/users/${userId}/voice`, { range, rows: "25" });
}

export function getMessageTab(key: string, userId: string, range: StalklyRange) {
    return cachedFetch<StalklyMessageTab>(key, `/users/${userId}/messages`, { range, rows: "25" });
}

export function getActivityFeed(key: string, userId: string, from: string, to: string) {
    return cachedFetch<StalklyActivityPage>(key, `/users/${userId}/activity`, { from: from || null, to: to || null });
}

export function getDistribution(key: string, userId: string, days: number) {
    return cachedFetch<StalklyDistribution>(key, `/users/${userId}/distribution`, { days: String(days) });
}

export function getPresence(key: string, userId: string) {
    return cachedFetch<StalklyPresenceSnapshot>(key, `/users/${userId}/presence`);
}

export function getPunishments(key: string, userId: string, offset: number) {
    return cachedFetch<StalklyPunishmentPage>(key, `/users/${userId}/punishments`, { offset: String(offset) });
}
