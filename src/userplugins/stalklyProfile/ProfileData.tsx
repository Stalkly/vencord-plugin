/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Stalkly and Vencord contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { Button } from "@components/Button";
import { Card } from "@components/Card";
import ErrorBoundary from "@components/ErrorBoundary";
import { ExpandableSection } from "@components/ExpandableCard";
import { Heading } from "@components/Heading";
import { CopyIcon } from "@components/Icons";
import { Paragraph } from "@components/Paragraph";
import { Span } from "@components/Span";
import { copyWithToast } from "@utils/discord";
import { useAwaiter } from "@utils/react";
import { filters, mapMangledModuleLazy } from "@webpack";
import { GuildStore, MaskedLink, Parser, Tooltip, useEffect, useState } from "@webpack/common";
import type { ComponentType, ReactNode } from "react";

import { clearStalklySession, getPresence, getPunishments, STALKLY_ORIGIN, StalklyPresence, StalklyUser } from "./api";
import { errorMessage, formatDate, formatEventType, hideOnError } from "./utils";

export type RequestProps = { userId: string; apiKey: string; };

type ProfileBioProps = {
    userBio: string;
    guildId?: string;
    textColor?: string;
    setLineClamp?: boolean;
};

const NativeProfile = mapMangledModuleLazy([".parseBioReact)", "animateOnHoverOrFocusOnly"], {
    Bio: filters.componentByCode(".parseBioReact)", "animateOnHoverOrFocusOnly")
}) as { Bio: ComponentType<ProfileBioProps>; };

const ProfileBio = ErrorBoundary.wrap((props: ProfileBioProps) => <NativeProfile.Bio {...props} />, {
    fallback: ({ wrappedProps }) => {
        const { userBio, guildId } = wrappedProps;
        let content: ReactNode = userBio;
        try {
            content = Parser.parse(userBio, false, { guildId, allowLinks: true, allowEmojiLinks: true });
        } catch { }
        return <div className="vc-stalkly-bio-fallback">{content}</div>;
    }
});

export function Section({ title, children }: { title: string; children: ReactNode; }) {
    return (
        <section className="vc-stalkly-section">
            <Heading tag="h3" size="sm" defaultColor={false} className="vc-stalkly-section-title">{title}</Heading>
            {children}
        </section>
    );
}

export function SectionStatus({ pending, error }: { pending: boolean; error: unknown; }) {
    return <Span size="xs" defaultColor={false} className="vc-stalkly-muted" role="status">{pending ? "Loading…" : error ? errorMessage(error) : "No activity in this period."}</Span>;
}

export function DataFields({ fields }: { fields: readonly (readonly [string, ReactNode])[]; }) {
    const visible = fields.filter(([, value]) => value != null && value !== "" && value !== false);
    if (!visible.length) return null;

    return (
        <Card className="vc-stalkly-info-card">
            <dl className="vc-stalkly-data-fields">
                {visible.map(([label, value], index) => (
                    <div key={`${label}:${index}`}>
                        <dt><Span size="xs" weight="medium" defaultColor={false}>{label}</Span></dt>
                        <dd><Span size="sm" weight="medium" defaultColor={false}>{value}</Span></dd>
                    </div>
                ))}
            </dl>
        </Card>
    );
}

export function ResponseDetails({ data }: { data: unknown; }) {
    const [open, setOpen] = useState(false);
    return (
        <details className="vc-stalkly-record" onToggle={event => setOpen(event.currentTarget.open)}>
            <summary>API response</summary>
            {open && <pre className="vc-stalkly-response">{JSON.stringify(data, null, 2)}</pre>}
        </details>
    );
}

export function guildDisplayName(id?: string, name?: string) {
    if (name && name !== id) return name;
    if (id) return GuildStore.getGuild(id)?.name;
}

function deviceText(devices?: Record<string, string>) {
    return Object.entries(devices ?? {}).map(([device, status]) => `${formatEventType(device)}: ${presenceLabel(status)}`).join(" · ");
}

function presenceLabel(status: string) {
    return status === "dnd" ? "Do Not Disturb" : formatEventType(status);
}

function StatusValue({ status }: { status: string; }) {
    return (
        <span className="vc-stalkly-status">
            <span className="vc-stalkly-presence" data-status={status} aria-hidden="true" />
            {presenceLabel(status)}
        </span>
    );
}

function UserIdValue({ userId }: { userId: string; }) {
    return (
        <span className="vc-stalkly-user-id">
            <code>{userId}</code>
            <Tooltip text="Copy user ID">
                {props => (
                    <Button {...props} type="button" size="iconOnly" variant="none" aria-label="Copy user ID"
                        className="vc-stalkly-copy" onClick={() => void copyWithToast(userId, "User ID copied")}>
                        <CopyIcon aria-hidden="true" />
                    </Button>
                )}
            </Tooltip>
        </span>
    );
}

export function ProfileDetails({ profile }: { profile: StalklyUser; }) {
    const { connections, stats, hidden_tabs: hiddenTabs } = profile;
    const accent = profile.accent_color == null ? undefined : `#${profile.accent_color.toString(16).padStart(6, "0")}`;
    const clanGuildName = profile.clan && guildDisplayName(profile.clan.guild_id, profile.guilds.find(guild => guild.id === profile.clan?.guild_id)?.name);
    return (
        <Section title="Profile details">
            {profile.bio && (
                <Card className="vc-stalkly-about">
                    <div className="vc-stalkly-bio">
                        <Heading tag="h4" size="xs" defaultColor={false}>About me</Heading>
                        <ProfileBio userBio={profile.bio} guildId={profile.scope.guild_id} textColor="none" setLineClamp={false} />
                    </div>
                </Card>
            )}
            <DataFields fields={[
                ["Discord user ID", <UserIdValue key="id" userId={profile.id} />],
                ["Pronouns", profile.pronouns],
                ["Account created", formatDate(profile.created_at)],
                ["First observed", formatDate(profile.first_seen)],
                ["Last observed", formatDate(profile.last_seen)],
                ["Active days (last 30)", !hiddenTabs.includes("messages") && !hiddenTabs.includes("voice") && stats.active_days?.toLocaleString()],
                ["Stalkly profile views", stats.views?.toLocaleString()],
                ["Status", profile.status && <StatusValue key="status" status={profile.status} />],
                ["Devices", deviceText(profile.devices)],
                ["Server tag", profile.clan && <span key="clan" className="vc-stalkly-clan">
                    <span className="vc-stalkly-clan-tag">
                        {profile.clan.badge_url && <img alt="" src={profile.clan.badge_url} onError={hideOnError} />}
                        {profile.clan.tag}
                    </span>
                    <Span size="xs" defaultColor={false} className="vc-stalkly-muted">{clanGuildName ?? profile.clan.guild_id}</Span>
                </span>],
                ["Profile color", accent && <span key="color"><i className="vc-stalkly-color" style={{ backgroundColor: accent }} /> {accent}</span>],
                ["Hidden sections", hiddenTabs.map(formatEventType).join(", ")]
            ]} />
            {!!connections?.length && (
                <ExpandableSection className="vc-stalkly-connections" initialExpanded
                    renderContent={() => (
                        <ul className="vc-stalkly-connections-list">
                            {connections.map((connection, index) => (
                                <li key={`${connection.type}:${connection.name}:${index}`}>
                                    <div>
                                        {connection.url && /^https?:\/\//i.test(connection.url)
                                            ? <MaskedLink href={connection.url} target="_blank" trusted={false}>{connection.name}</MaskedLink>
                                            : <Span weight="semibold" defaultColor={false}>{connection.name}</Span>}
                                        <Paragraph size="xs" defaultColor={false} className="vc-stalkly-muted">{formatEventType(connection.type)}</Paragraph>
                                    </div>
                                    <Span size="xs" defaultColor={false} className="vc-stalkly-muted">{connection.verified ? "Verified" : "Unverified"}</Span>
                                </li>
                            ))}
                        </ul>
                    )}>
                    <Heading tag="h4" size="xs" defaultColor={false}>Connected accounts</Heading>
                </ExpandableSection>
            )}
            {hiddenTabs.length === 0 && <ResponseDetails data={profile} />}
        </Section>
    );
}

export function ServerDetails({ profile }: { profile: StalklyUser; }) {
    const showsMessages = !profile.hidden_tabs.includes("messages");
    const showsVoice = !profile.hidden_tabs.includes("voice");

    return (
        <Section title={`Servers (${profile.guild_count ?? profile.guilds.length})`}>
            {profile.guilds.length === 0 && <p className="vc-stalkly-muted">Stalkly returned no servers for this member.</p>}
            {profile.guilds.map(guild => (
                <details className="vc-stalkly-record" key={guild.id}>
                    <summary className="vc-stalkly-server-heading">
                        {guild.icon_url && <img className="vc-stalkly-guild-icon" src={guild.icon_url} alt="" onError={hideOnError} />}
                        <span>
                            <strong>{guildDisplayName(guild.id, guild.name) ?? "Unknown server"}</strong>
                            {guild.nick && <span className="vc-stalkly-muted">Nickname: {guild.nick}</span>}
                        </span>
                    </summary>
                    <DataFields fields={[
                        ["Server ID", guild.id],
                        ["Members", guild.members?.toLocaleString()],
                        ["Messages", showsMessages && guild.messages.toLocaleString()],
                        ["Voice time", showsVoice && `${guild.voice_text} (${guild.voice_seconds.toLocaleString()} seconds)`]
                    ]} />
                </details>
            ))}
        </Section>
    );
}

const activityTypes = ["Playing", "Streaming", "Listening", "Watching", "Custom status", "Competing"];

function PresenceContents({ presence }: { presence: StalklyPresence; }) {
    const { spotify, activities } = presence;
    return (
        <>
            <DataFields fields={[
                ["Status", <StatusValue key="status" status={presence.status} />],
                ["Devices", deviceText(presence.devices)]
            ]} />
            {activities.map((activity, index) => (
                <details className="vc-stalkly-record" key={`${activity.type}:${activity.name}:${index}`} open>
                    <summary>{activity.name} · {activityTypes[activity.type] ?? `Type ${activity.type}`}</summary>
                    {activity.large_image_url && <img className="vc-stalkly-activity-art" alt={activity.large_text ?? ""} src={activity.large_image_url} onError={hideOnError} />}
                    <DataFields fields={[
                        ["Details", activity.details], ["State", activity.state], ["Art label", activity.large_text],
                        ["Started", formatDate(activity.start)], ["Ends", formatDate(activity.end)]
                    ]} />
                </details>
            ))}
            {spotify && (
                <details className="vc-stalkly-record" open>
                    <summary>Spotify · {spotify.song}</summary>
                    {spotify.album_art_url && <img className="vc-stalkly-activity-art" src={spotify.album_art_url} alt="" onError={hideOnError} />}
                    <DataFields fields={[
                        ["Artist", spotify.artist], ["Album", spotify.album],
                        ["Started", formatDate(spotify.start)], ["Ends", formatDate(spotify.end)]
                    ]} />
                </details>
            )}
            <ResponseDetails data={presence} />
        </>
    );
}

export function PresenceDetails({ userId, apiKey, hideProfile }: RequestProps & { hideProfile: (hidden: true) => void; }) {
    const [snapshot, error, pending] = useAwaiter(() => getPresence(apiKey, userId));
    const [updates, setUpdates] = useState<StalklyPresence | null>(null);
    const [expired, setExpired] = useState(false);
    const streamUrl = snapshot?.stream_url;

    useEffect(() => {
        if (!streamUrl || !URL.canParse(streamUrl)) return;
        const url = new URL(streamUrl);
        if (url.origin !== STALKLY_ORIGIN || url.pathname !== "/api/public/v1/presence/stream") return;

        const stream = new EventSource(url);
        stream.addEventListener("presence", event => {
            try {
                const presence = JSON.parse(event.data) as StalklyPresence;
                if (presence.user_id === userId) setUpdates(presence);
            } catch { }
        });
        stream.addEventListener("expired", () => {
            stream.close();
            setExpired(true);
        });
        stream.addEventListener("gone", () => {
            stream.close();
            clearStalklySession();
            hideProfile(true);
        });
        return () => stream.close();
    }, [streamUrl, userId, hideProfile]);

    if (!snapshot) return <Section title="Presence"><SectionStatus pending={pending} error={error} /></Section>;
    const { stream_url: _streamUrl, stream_expires_at: _streamExpiresAt, ...presence } = snapshot;

    return (
        <Section title="Presence">
            {expired && <span className="vc-stalkly-muted">Live feed expired. Reopen Presence to refresh.</span>}
            <PresenceContents presence={updates ?? presence} />
        </Section>
    );
}

function ModerationPage({ userId, apiKey, offset, setOffset }: RequestProps & { offset: number; setOffset: (offset: number) => void; }) {
    const [page, error, pending] = useAwaiter(() => getPunishments(apiKey, userId, offset));

    return (
        <Section title="Moderation records">
            {!page ? <SectionStatus pending={pending} error={error} /> : (
                <>
                    <div className="vc-stalkly-controls">
                        <span className="vc-stalkly-muted">{page.total.toLocaleString()} records returned</span>
                        {page.total > page.limit && (
                            <div className="vc-stalkly-segmented">
                                <button type="button" disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - page.limit))}>Previous</button>
                                <button type="button" disabled={!page.count || offset + page.count >= page.total} onClick={() => setOffset(offset + page.count)}>Next</button>
                            </div>
                        )}
                    </div>
                    {page.punishments.map(record => (
                        <details className="vc-stalkly-record" key={record.id}>
                            <summary>
                                {formatEventType(record.type)} · {guildDisplayName(record.guild_id, record.guild_name) ?? record.guild_id}
                            </summary>
                            <DataFields fields={[
                                ["Source", record.source === "gateway" ? "Observed by Stalkly" : "Reported via partner API"],
                                ["Reason", record.reason],
                                ["Recorded", formatDate(record.created_at)],
                                ["Expires", formatDate(record.expires_at)],
                                ["Expired", record.expired == null ? undefined : record.expired ? "Yes" : "No"],
                                ["Moderator", record.moderator_name],
                                ["Moderator ID", record.moderator_id],
                                ["Issuer ID", record.issuer_user_id],
                                ["Server ID", record.guild_id],
                                ["Record ID", record.id],
                                ["External case ID", record.external_id]
                            ]} />
                        </details>
                    ))}
                    <ResponseDetails data={page} />
                </>
            )}
        </Section>
    );
}

export function ModerationDetails(request: RequestProps) {
    const [offset, setOffset] = useState(0);
    return <ModerationPage key={offset} {...request} offset={offset} setOffset={setOffset} />;
}
