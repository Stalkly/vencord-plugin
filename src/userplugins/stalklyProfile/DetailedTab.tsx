/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Stalkly and Vencord contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { Button } from "@components/Button";
import { openUserProfile } from "@utils/discord";
import { useAwaiter } from "@utils/react";
import { Avatar, useState } from "@webpack/common";
import type { ReactNode } from "react";

import {
    cdnAvatarUrl,
    cdnGuildIconUrl,
    getActivityFeed,
    getDistribution,
    getMessageTab,
    getVoiceTab,
    StalklyRange,
    StalklyUser
} from "./api";
import {
    DataFields,
    guildDisplayName,
    ModerationDetails,
    PresenceDetails,
    ProfileDetails,
    RequestProps,
    ResponseDetails,
    Section,
    SectionStatus,
    ServerDetails
} from "./ProfileData";
import { asButton, formatDate, formatDuration, formatEventType, formatRelativeTime, hideOnError } from "./utils";

const EVENT_LABELS: Record<string, string> = {
    VOICE_JOIN: "Joined voice",
    VOICE_LEAVE: "Left voice",
    VOICE_MOVE: "Moved voice channel",
    MIC_ON: "Unmuted",
    MIC_OFF: "Muted",
};

const EVENT_COLORS: Record<string, string> = {
    VOICE_JOIN: "vc-stalkly-evt-join",
    MIC_ON: "vc-stalkly-evt-join",
    STATUS_ONLINE: "vc-stalkly-evt-join",
    VOICE_LEAVE: "vc-stalkly-evt-leave",
    MIC_OFF: "vc-stalkly-evt-leave",
    STATUS_DND: "vc-stalkly-evt-leave",
    VOICE_MOVE: "vc-stalkly-evt-move",
    STATUS_IDLE: "vc-stalkly-evt-idle",
    STATUS_OFFLINE: "vc-stalkly-evt-default",
};

function eventMeta(type: string) {
    return {
        label: EVENT_LABELS[type] ?? formatEventType(type),
        className: EVENT_COLORS[type] ?? "vc-stalkly-evt-default",
    };
}

function ListSection<T>({ title, items, children }: {
    title: string; items: T[]; children: (item: T) => ReactNode;
}) {
    return (
        <Section title={title}>
            {items.length > 0
                ? <div className="vc-stalkly-table">{items.map(children)}</div>
                : <SectionStatus pending={false} error={null} />}
        </Section>
    );
}

function RowIcon({ src, name, round }: { src?: string; name: string; round?: boolean; }) {
    const cls = round ? "vc-stalkly-row-icon vc-stalkly-row-icon-round" : "vc-stalkly-row-icon";
    if (src && round) return <Avatar src={src} size="SIZE_24" aria-hidden />;
    return src
        ? <img src={src} alt={name} className={cls} onError={hideOnError} />
        : <div className={`${cls} vc-stalkly-row-icon-fallback`}>{name.charAt(0)}</div>;
}

function RowText({ name, sub }: { name: string; sub: string; }) {
    return (
        <div className="vc-stalkly-row-info">
            <span className="vc-stalkly-row-name">{name}</span>
            <span className="vc-stalkly-row-sub">{sub}</span>
        </div>
    );
}

function ChannelRow({ channel, right }: {
    channel: { channel_id: string; name: string; guild_id: string; guild_name: string; guild_icon?: string; }; right: ReactNode;
}) {
    const server = guildDisplayName(channel.guild_id, channel.guild_name) ?? channel.guild_id;
    return (
        <div className="vc-stalkly-table-row" title={`Channel ID: ${channel.channel_id} · Server ID: ${channel.guild_id}`}>
            <RowIcon src={cdnGuildIconUrl(channel.guild_id, channel.guild_icon)} name={server} />
            <RowText name={channel.name || channel.channel_id} sub={server} />
            <div className="vc-stalkly-row-stats">{right}</div>
        </div>
    );
}

function PersonRow({ userId, avatar, name, handle, guildName, guildId, right }: {
    userId: string; avatar?: string; name: string; handle: string; guildName: string; guildId: string; right: ReactNode;
}) {
    const server = guildDisplayName(guildId, guildName) ?? guildId;
    return (
        <div className="vc-stalkly-table-row vc-stalkly-table-row-clickable" {...asButton(() => openUserProfile(userId))}>
            <RowIcon src={cdnAvatarUrl(userId, avatar)} name={name} round />
            <RowText name={name} sub={[handle && `@${handle}`, server].filter(Boolean).join(" · ")} />
            <div className="vc-stalkly-row-stats">{right}</div>
        </div>
    );
}

const weekdays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const hours = Array.from({ length: 24 }, (_, hour) => `${String(hour).padStart(2, "0")}:00`);

export function ActivityChart({ title, series, weekly = false, voice = false, countLabel = "messages" }: {
    title: string; series: number[]; weekly?: boolean; voice?: boolean; countLabel?: string;
}) {
    const [selected, setSelected] = useState<number | null>(null);
    const labels = weekly ? weekdays : hours;
    const max = Math.max(1, ...series);
    const peak = series.indexOf(max);
    const active = selected ?? peak;
    const formatValue = (value: number) => voice ? formatDuration(value) : `${value.toLocaleString()} ${countLabel}`;

    return (
        <div className="vc-stalkly-chart">
            <div className="vc-stalkly-chart-heading">
                <strong>{title}</strong>
                <span className="vc-stalkly-muted" aria-live="polite">
                    {active >= 0 && `${selected == null ? "Peak " : ""}${labels[active]} · ${formatValue(series[active])}`}
                </span>
            </div>
            <div className="vc-stalkly-chart-bars">
                {series.map((value, index) => (
                    <button
                        key={labels[index]}
                        type="button"
                        title={`${labels[index]} · ${formatValue(value)}`}
                        aria-label={`${labels[index]}, ${formatValue(value)}`}
                        data-highlighted={index === active}
                        onFocus={() => setSelected(index)}
                        onClick={() => setSelected(index)}
                        onMouseEnter={() => setSelected(index)}
                    >
                        <span style={{ height: `${value / max * 100}%` }} />
                    </button>
                ))}
            </div>
            <div className="vc-stalkly-chart-axis" aria-hidden="true">
                <span>{labels[0]}</span><span>{weekly ? "Thu" : "12:00"}</span><span>{labels.at(-1)}</span>
            </div>
        </div>
    );
}

function DistributionCharts({ userId, apiKey, days, weekly, hiddenTabs }: RequestProps & {
    days: number; weekly: boolean; hiddenTabs: string[];
}) {
    const [dist, error, pending] = useAwaiter(() => getDistribution(apiKey, userId, days));
    if (!dist) return <SectionStatus pending={pending} error={error} />;

    return (
        <>
            <div className="vc-stalkly-charts">
                {!hiddenTabs.includes("messages") && (
                    <ActivityChart key={String(weekly)} title="Messages per active day" weekly={weekly}
                        series={weekly ? dist.msgs_weekly : dist.msgs_hourly} />
                )}
                {!hiddenTabs.includes("voice") && (
                    <ActivityChart key={`voice:${weekly}`} title="Voice time per participant" weekly={weekly}
                        series={weekly ? dist.voice_weekly : dist.voice_hourly} voice />
                )}
            </div>
            {hiddenTabs.length === 0 && <ResponseDetails data={dist} />}
        </>
    );
}

function ActivityDistributionSection({ userId, apiKey, hiddenTabs }: RequestProps & { hiddenTabs: string[]; }) {
    const [weekly, setWeekly] = useState(false);
    const [days, setDays] = useState(30);

    if (hiddenTabs.includes("messages") && hiddenTabs.includes("voice")) {
        return <Section title="Activity patterns"><span className="vc-stalkly-muted">Message and voice stats are hidden.</span></Section>;
    }

    return (
        <Section title="Activity patterns">
            <div className="vc-stalkly-controls">
                <div className="vc-stalkly-segmented" role="group" aria-label="Group activity by">
                    <button type="button" aria-pressed={!weekly} onClick={() => setWeekly(false)}>Hour (UTC)</button>
                    <button type="button" aria-pressed={weekly} onClick={() => setWeekly(true)}>Weekday (UTC)</button>
                </div>
                <select aria-label="Chart date range" value={days} onChange={e => setDays(Number(e.currentTarget.value))}>
                    <option value={7}>Last 7 days</option>
                    <option value={30}>Last 30 days</option>
                    <option value={90}>Last 90 days</option>
                </select>
            </div>
            <DistributionCharts key={days} {...{ userId, apiKey, days, weekly, hiddenTabs }} />
        </Section>
    );
}

function VoiceSection({ userId, apiKey, range }: RequestProps & { range: StalklyRange; }) {
    const [voice, error, pending] = useAwaiter(() => getVoiceTab(apiKey, userId, range));
    if (!voice) return <Section title="Voice"><SectionStatus pending={pending} error={error} /></Section>;

    return (
        <>
            <Section title="Voice totals">
                <DataFields fields={[
                    ["Sessions in this period", voice.total_sessions?.toLocaleString()],
                    ["Voice time (all time)", voice.total_seconds == null ? undefined : `${formatDuration(voice.total_seconds)} (${voice.total_seconds.toLocaleString()} seconds)`]
                ]} />
            </Section>
            <ListSection
                title="Top voice channels"
                items={voice.top_channels.filter(c => c.sessions > 0 || c.seconds > 0)}
            >
                {c => (
                    <ChannelRow
                        key={c.channel_id}
                        channel={c}
                        right={<><span>{c.sessions} sessions</span><span>{formatDuration(c.seconds)}</span><span>{Math.round(c.share * 100)}% of joins</span></>}
                    />
                )}
            </ListSection>

            <ListSection
                title="Shared voice time"
                items={voice.contacts.filter(c => c.sessions > 0 || c.total_seconds > 0)}
            >
                {c => (
                    <PersonRow
                        key={`${c.user_id}:${c.guild_id}`}
                        userId={c.user_id}
                        avatar={c.avatar}
                        name={c.name}
                        handle={c.handle}
                        guildName={c.guild_name}
                        guildId={c.guild_id}
                        right={
                            <>
                                <span>{c.sessions} sessions · {c.count} shared joins</span>
                                <span>{formatDuration(c.total_seconds)}</span>
                                <span className="vc-stalkly-row-sub">avg {formatDuration(c.avg_seconds)}</span>
                            </>
                        }
                    />
                )}
            </ListSection>
            <ResponseDetails data={voice} />
        </>
    );
}

function MessagesSection({ userId, apiKey, range }: RequestProps & { range: StalklyRange; }) {
    const [msgs, error, pending] = useAwaiter(() => getMessageTab(apiKey, userId, range));
    if (!msgs) return <Section title="Messages"><SectionStatus pending={pending} error={error} /></Section>;

    return (
        <>
            <ListSection
                title="Top message channels"
                items={msgs.top_channels.filter(c => c.count > 0)}
            >
                {c => (
                    <ChannelRow
                        key={c.channel_id}
                        channel={c}
                        right={<><span>{c.count.toLocaleString()} msgs</span><span>{Math.min(100, Math.round(c.share * 100))}%</span></>}
                    />
                )}
            </ListSection>

            <ListSection
                title="Most replied to"
                items={msgs.contacts.filter(c => c.count > 0)}
            >
                {c => (
                    <PersonRow
                        key={`${c.user_id}:${c.guild_id}`}
                        userId={c.user_id}
                        avatar={c.avatar}
                        name={c.name}
                        handle={c.handle}
                        guildName={c.guild_name}
                        guildId={c.guild_id}
                        right={<span>{c.count} replies</span>}
                    />
                )}
            </ListSection>
            <ResponseDetails data={msgs} />
        </>
    );
}

function ActivityFeed({ userId, apiKey, from, to, profile }: RequestProps & {
    from: string; to: string; profile: StalklyUser;
}) {
    const [page, error, pending] = useAwaiter(() => getActivityFeed(apiKey, userId, from, to));
    if (!page?.events.length) return <SectionStatus pending={pending} error={error} />;

    return (
        <>
            <p className="vc-stalkly-muted">{page.count ?? page.events.length} recent events</p>
            <div className="vc-stalkly-timeline">
                {page.events.map(event => {
                    const meta = eventMeta(event.type);
                    const knownGuild = profile.guilds.find(guild => guild.id === event.guild_id);
                    const server = guildDisplayName(event.guild_id, event.guild_name || knownGuild?.name);
                    return (
                        <details className="vc-stalkly-record" key={event.id}>
                            <summary className="vc-stalkly-event-heading">
                                <span className={`vc-stalkly-timeline-dot ${meta.className}`} />
                                <span className="vc-stalkly-row-info">
                                    <span className="vc-stalkly-row-name">{meta.label}</span>
                                    <span className="vc-stalkly-row-sub">
                                        {[server, event.channel_name, event.activity?.name].filter(Boolean).join(" · ")}
                                    </span>
                                </span>
                                <time className="vc-stalkly-row-sub" dateTime={event.timestamp} title={formatDate(event.timestamp)}>
                                    {formatRelativeTime(event.timestamp)}
                                </time>
                            </summary>
                            <DataFields fields={[
                                ["Timestamp", formatDate(event.timestamp)],
                                ["Server", server],
                                ["Server ID", event.guild_id],
                                ["Channel", event.channel_name],
                                ["Channel ID", event.channel_id],
                                ["Previous channel", event.from_channel_name],
                                ["Previous channel ID", event.from_channel_id],
                                ["Duration", event.duration_seconds == null ? undefined : `${formatDuration(event.duration_seconds)} (${event.duration_seconds.toLocaleString()} seconds)`],
                                ["People in voice", event.voice_count ?? event.voice_members?.length],
                                ["Message ID", event.message_id],
                                ["Replied to", event.reply?.author_name],
                                ["Reply author ID", event.reply?.author_id],
                                ["Devices", event.client_status],
                                ["Activity", event.activity?.name],
                                ["Details", event.activity?.details],
                                ["State", event.activity?.state],
                                ["Started", formatDate(event.activity?.started_at)],
                                ["Ended", formatDate(event.activity?.ended_at)]
                            ]} />
                            <ResponseDetails data={event} />
                        </details>
                    );
                })}
            </div>
            <ResponseDetails data={page} />
        </>
    );
}

function ActivityFeedSection({ userId, apiKey, profile }: RequestProps & { profile: StalklyUser; }) {
    const [dates, setDates] = useState({ from: "", to: "" });

    return (
        <Section title="Recent activity">
            <form className="vc-stalkly-controls vc-stalkly-date-range" onSubmit={event => {
                event.preventDefault();
                const form = new FormData(event.currentTarget);
                setDates({ from: String(form.get("from") ?? ""), to: String(form.get("to") ?? "") });
            }}>
                <label>From (UTC) <input type="date" name="from" /></label>
                <label>To (UTC) <input type="date" name="to" /></label>
                <button className="vc-stalkly-action" type="submit">Apply dates</button>
            </form>
            <ActivityFeed key={`${dates.from}:${dates.to}`} {...{ userId, apiKey, profile }} {...dates} />
        </Section>
    );
}

const views = [
    ["overview", "Overview"],
    ["servers", "Servers"],
    ["activity", "Activity"],
    ["interactions", "Interactions"],
    ["punishments", "Moderation"]
] as const;

const activityViews = [["patterns", "Patterns"], ["recent", "Timeline"], ["presence", "Presence"]] as const;
const interactionViews = [["messages", "Messages"], ["voice", "Voice"]] as const;

function ViewSelector<T extends string>({ items, value, onChange, label, main }: {
    items: ReadonlyArray<readonly [T, string]>;
    value: T;
    onChange: (value: T) => void;
    label: string;
    main?: boolean;
}) {
    return (
        <div className={main ? "vc-stalkly-segmented vc-stalkly-main-nav" : "vc-stalkly-segmented"} role="group" aria-label={label}>
            {items.map(([id, text]) => (
                <Button type="button" key={id} variant="none" size="xs" aria-pressed={value === id} onClick={() => onChange(id)}>
                    {text}
                </Button>
            ))}
        </div>
    );
}

export default function StalklyDetailSections({ profile, apiKey, overview, hideProfile }: {
    profile: StalklyUser; apiKey: string; overview: ReactNode; hideProfile: (hidden: true) => void;
}) {
    const [view, setView] = useState<typeof views[number][0]>("overview");
    const [activityView, setActivityView] = useState<typeof activityViews[number][0]>("patterns");
    const [interactionView, setInteractionView] = useState<typeof interactionViews[number][0]>("messages");
    const [range, setRange] = useState<StalklyRange>("all");
    const request = { userId: profile.id, apiKey };
    const active = view === "activity" ? activityView : view === "interactions" ? interactionView : view;
    const hidden = profile.hidden_tabs.includes(active === "recent" ? "activity" : active);

    return (
        <>
            <ViewSelector items={views} value={view} onChange={setView} label="Stalkly sections" main />
            {view === "activity" && <ViewSelector items={activityViews} value={activityView} onChange={setActivityView} label="Activity views" />}
            {view === "interactions" && (
                <div className="vc-stalkly-controls">
                    <ViewSelector items={interactionViews} value={interactionView} onChange={setInteractionView} label="Interaction views" />
                    {!hidden && (
                        <select aria-label="Activity range" value={range} onChange={e => setRange(e.currentTarget.value as StalklyRange)}>
                            <option value="day">Last day</option>
                            <option value="week">Last week</option>
                            <option value="month">Last month</option>
                            <option value="all">All time</option>
                        </select>
                    )}
                </div>
            )}
            <div className="vc-stalkly-view">
                {hidden ? <div className="vc-stalkly-section vc-stalkly-muted">This member has hidden this section.</div> : (
                    <>
                        {active === "overview" && <>{overview}<ProfileDetails profile={profile} /></>}
                        {active === "servers" && <ServerDetails profile={profile} />}
                        {active === "patterns" && <ActivityDistributionSection {...request} hiddenTabs={profile.hidden_tabs} />}
                        {active === "presence" && <PresenceDetails {...request} hideProfile={hideProfile} />}
                        {active === "recent" && <ActivityFeedSection {...request} profile={profile} />}
                        {active === "voice" && <VoiceSection key={range} {...request} range={range} />}
                        {active === "messages" && <MessagesSection key={range} {...request} range={range} />}
                        {active === "punishments" && <ModerationDetails {...request} />}
                    </>
                )}
            </div>
        </>
    );
}
