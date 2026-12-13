/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Stalkly and Vencord contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { showNotification } from "@api/Notifications";
import type { KeyboardEvent, SyntheticEvent } from "react";

import { STALKLY_ORIGIN, StalklyApiError } from "./api";

let cspRequestInFlight: Promise<string | undefined> | null = null;
let connectionRequiresRestart = false;
const restartMessage = "Restart Discord to finish connecting to stalkly.app.";

export function ensureStalklyCspAllowed(): Promise<string | undefined> {
    if (IS_WEB) return Promise.resolve(undefined);
    if (connectionRequiresRestart) return Promise.resolve(restartMessage);

    return cspRequestInFlight ??= (async () => {
        try {
            const alreadyAllowed = await VencordNative.csp.isDomainAllowed(STALKLY_ORIGIN, ["connect-src"]);
            if (alreadyAllowed) return;

            const result = await VencordNative.csp.requestAddOverride(STALKLY_ORIGIN, ["connect-src"], "StalklyProfile");
            if (result === "ok") {
                connectionRequiresRestart = true;
                showNotification({
                    title: "StalklyProfile",
                    body: restartMessage
                });
                return restartMessage;
            }
            return "Vencord needs permission to connect to stalkly.app.";
        } catch (error) {
            console.warn("[StalklyProfile] Could not configure the connection to stalkly.app", error);
            return "Vencord could not configure permissions for stalkly.app.";
        } finally {
            cspRequestInFlight = null;
        }
    })();
}

export function errorMessage(error: unknown) {
    if (!(error instanceof StalklyApiError)) return "Could not reach Stalkly. Check your connection and try again.";

    switch (error.code) {
        case "missing_key": return "Add a Stalkly API key in the plugin settings.";
        case "invalid_key": return "Stalkly could not verify this API key.";
        case "key_disabled": return "This API key is disabled.";
        case "account_suspended": return "The Stalkly account for this key is suspended.";
        case "own_account_only": return "A Free key can only open its own Stalkly profile.";
        case "profile_hidden": return "This member has hidden their Stalkly profile.";
        case "tab_hidden": return "This member has hidden this section.";
        case "partner_only": return "Use a Partner API key to view moderation records.";
    }
    if (error.status === 404) return "Stalkly has no profile for this member.";
    if (error.status === 429 || error.status === 503) {
        const reason = error.status === 429 ? "Stalkly request limit reached." : "Stalkly is temporarily unavailable.";
        return error.retryAt ? `${reason} Try again after ${new Date(error.retryAt).toLocaleTimeString()}.` : reason;
    }
    return "Could not load Stalkly data.";
}

export function formatDate(value?: string | number | null) {
    if (value == null) return;
    const date = new Date(value);
    if (Number.isFinite(date.getTime())) return date.toLocaleString();
}

export function openStalklyLink(url: string) {
    if (!URL.canParse(url)) return;
    const target = new URL(url);
    if (target.origin === STALKLY_ORIGIN) void VencordNative.native.openExternal(target.href);
}

export function formatRelativeTime(iso: string): string {
    const diffSec = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
    if (diffSec < 60) return "just now";

    const units: [number, string][] = [
        [31536000, "y"],
        [2592000, "mo"],
        [86400, "d"],
        [3600, "h"],
        [60, "m"],
    ];

    for (const [secs, label] of units) {
        const value = Math.floor(diffSec / secs);
        if (value >= 1) return `${value}${label} ago`;
    }
    return "just now";
}

export function formatDuration(totalSeconds: number): string {
    const secs = Math.max(0, Math.round(totalSeconds));
    const days = Math.floor(secs / 86400);
    const hours = Math.floor((secs % 86400) / 3600);
    const minutes = Math.floor((secs % 3600) / 60);
    const seconds = secs % 60;

    if (days > 0) return `${days}d ${hours}h`;
    if (hours > 0) return `${hours}h ${minutes}m`;
    if (minutes > 0) return `${minutes}m`;
    return `${seconds}s`;
}

export function asButton(onActivate: () => void) {
    return {
        role: "button",
        tabIndex: 0,
        onClick: onActivate,
        onKeyDown: (e: KeyboardEvent) => {
            if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onActivate();
            }
        },
    };
}

export function hideOnError(e: SyntheticEvent<HTMLImageElement>) {
    e.currentTarget.style.display = "none";
}

export function formatEventType(type: string): string {
    return type
        .toLowerCase()
        .split("_")
        .map(w => w.charAt(0).toUpperCase() + w.slice(1))
        .join(" ");
}
