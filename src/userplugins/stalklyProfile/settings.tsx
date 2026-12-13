/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Stalkly and Vencord contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { definePluginSettings } from "@api/Settings";
import { useAwaiter } from "@utils/react";
import { OptionType } from "@utils/types";
import { useState } from "@webpack/common";

import { clearStalklySession, getKeyInfo, STALKLY_ORIGIN } from "./api";
import { ensureStalklyCspAllowed, errorMessage, openStalklyLink } from "./utils";

export const settings = definePluginSettings({
    apiKey: {
        type: OptionType.STRING,
        description: "Personal API key from the Stalkly dashboard.",
        placeholder: "stk_…",
        componentProps: { type: "password", autoComplete: "off", spellCheck: false },
        default: "",
        onChange: clearStalklySession
    },
    scopeToGuild: {
        type: OptionType.BOOLEAN,
        description: "Use the current server for the profile summary when available.",
        default: true
    },
    showBadges: {
        type: OptionType.BOOLEAN,
        description: "Show badges next to the profile handle.",
        default: true
    }
});

function ConnectionResult({ apiKey }: { apiKey: string; }) {
    const [info, error, pending] = useAwaiter(async () => {
        const permissionMessage = await ensureStalklyCspAllowed();
        return permissionMessage ?? await getKeyInfo(apiKey);
    });

    let message = "Checking API key…";
    if (!pending) {
        if (typeof info === "string") {
            message = info;
        } else if (info) {
            const { minute_remaining: minute, day_remaining: day } = info.usage;
            message = minute === null && day === null
                ? `${info.tier.toUpperCase()} · Unlimited requests`
                : `${info.tier.toUpperCase()} · ${minute ?? "∞"} remaining this minute · ${day ?? "∞"} remaining today`;
        } else {
            message = errorMessage(error);
        }
    }
    return (
        <span className="vc-stalkly-muted" role="status">
            {message}
        </span>
    );
}

function ConnectionCheck({ apiKey }: { apiKey: string; }) {
    const [attempt, setAttempt] = useState(0);
    return (
        <div className="vc-stalkly-connection">
            <div>
                <button type="button" className="vc-stalkly-action" onClick={() => openStalklyLink(`${STALKLY_ORIGIN}/dashboard/api`)}>Get an API key ↗</button>
                <button type="button" className="vc-stalkly-action" onClick={() => setAttempt(value => value + 1)} disabled={!apiKey}>Check connection</button>
            </div>
            {attempt > 0 && <ConnectionResult key={attempt} apiKey={apiKey} />}
        </div>
    );
}

export function ConnectionSettings() {
    const { apiKey } = settings.use(["apiKey"]);
    return <ConnectionCheck key={apiKey} apiKey={apiKey.trim()} />;
}
