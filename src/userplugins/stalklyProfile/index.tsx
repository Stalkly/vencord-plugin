/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Stalkly and Vencord contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import "./style.css";

import { NavContextMenuPatchCallback } from "@api/ContextMenu";
import { Button } from "@components/Button";
import ErrorBoundary from "@components/ErrorBoundary";
import { ClockIcon, EyeIcon, Microphone, NotesIcon, OpenExternalIcon, OwnerCrownIcon, RightArrow, StarOutlined, UpArrowIcon } from "@components/Icons";
import { openPluginModal } from "@components/settings/tabs/plugins/PluginModal";
import { useAwaiter } from "@utils/react";
import definePlugin from "@utils/types";
import { User } from "@vencord/discord-types";
import { Menu, Modal, openModal, SelectedGuildStore, Tooltip, useState, useStateFromStores } from "@webpack/common";

import { clearStalklySession, getStalklyProfile, StalklyBadge, StalklyUser } from "./api";
import StalklyDetailSections, { ActivityChart } from "./DetailedTab";
import { guildDisplayName } from "./ProfileData";
import { ConnectionSettings, settings } from "./settings";
import { ensureStalklyCspAllowed, errorMessage, formatEventType, hideOnError, openStalklyLink } from "./utils";

type LauncherVariant = "popout" | "sidebar";
type ProfileUser = Pick<User, "id" | "bot">;

function openStalklyModal(user: ProfileUser) {
    openModal(props => (
        <Modal {...props} size="lg" title="Stalkly profile">
            <SafeStalklyPanel user={user} />
        </Modal>
    ));
}

function ProfileBadge({ badge }: { badge: StalklyBadge; }) {
    const [brokenIcon, setBrokenIcon] = useState(false);
    const name = badge.description || formatEventType(badge.id);

    return (
        <Tooltip text={name}>
            {props => (
                <span {...props} className="vc-stalkly-header-badge" role="img" aria-label={name} tabIndex={0}>
                    {badge.icon && !brokenIcon
                        ? <img src={badge.icon} width={18} height={18} alt="" onError={() => setBrokenIcon(true)} />
                        : <StarOutlined aria-hidden="true" />}
                </span>
            )}
        </Tooltip>
    );
}

function ProfileHeader({ profile }: { profile: StalklyUser; }) {
    const { showBadges } = settings.use(["showBadges"]);
    const { profile_url: profileUrl } = profile;
    const hasBadges = showBadges && profile.badges.length > 0;
    const scopedGuild = profile.guilds.find(guild => guild.id === profile.scope.guild_id);
    const scopeLabel = profile.scope.type === "guild"
        ? guildDisplayName(profile.scope.guild_id, scopedGuild?.name) ?? "Current server"
        : "All tracked servers";
    const profileContext = [scopeLabel, scopedGuild?.nick && `Nickname: ${scopedGuild.nick}`].filter(Boolean).join(" · ");
    return (
        <header className="vc-stalkly-card vc-stalkly-header">
            {profile.banner_url && <img className="vc-stalkly-cover" src={profile.banner_url} alt="" onError={hideOnError} />}
            {profile.avatar_url && (
                <span className="vc-stalkly-avatar-wrap">
                    <img className="vc-stalkly-avatar" src={profile.avatar_url} alt="" onError={hideOnError} />
                    {profile.decoration_url && <img className="vc-stalkly-avatar-decoration" src={profile.decoration_url} alt="" onError={hideOnError} />}
                </span>
            )}
            <div className="vc-stalkly-identity">
                <div className="vc-stalkly-identity-name">
                    <span className="vc-stalkly-title" title={profile.name}>{profile.name}</span>
                    {profile.status && (
                        <span className="vc-stalkly-presence" data-status={profile.status}
                            title={profile.status} role="img" aria-label={`Presence: ${profile.status}`} />
                    )}
                </div>
                {(profile.handle || hasBadges) && (
                    <div className="vc-stalkly-byline">
                        {profile.handle && <span className="vc-stalkly-handle">@{profile.handle}</span>}
                        {hasBadges && profile.badges.map(badge => <ProfileBadge key={badge.id} badge={badge} />)}
                    </div>
                )}
                <span className="vc-stalkly-muted vc-stalkly-profile-context" title={profileContext}>{profileContext}</span>
            </div>
            {profileUrl && (
                <Button type="button" variant="none" size="xs" className="vc-stalkly-action" onClick={() => openStalklyLink(profileUrl)}>
                    Website <OpenExternalIcon aria-hidden="true" />
                </Button>
            )}
        </header>
    );
}

function ProfileOverview({ profile }: { profile: StalklyUser; }) {
    const { stats, hidden_tabs: hiddenTabs } = profile;
    const messagesVisible = !hiddenTabs.includes("messages");
    const voiceVisible = !hiddenTabs.includes("voice");
    const metricGroups = [
        {
            id: "primary",
            metrics: [
                messagesVisible && { label: "Messages", value: stats.messages.toLocaleString(), Icon: NotesIcon },
                voiceVisible && { label: "Voice time", value: stats.voice_text, Icon: Microphone }
            ].filter(metric => metric !== false)
        },
        {
            id: "secondary",
            metrics: [
                messagesVisible && { label: "Level", value: stats.level.toLocaleString(), Icon: UpArrowIcon },
                messagesVisible && voiceVisible && { label: "Activity streak", value: `${stats.streak.toLocaleString()}d`, Icon: ClockIcon },
                messagesVisible && profile.scope.type === "guild" && stats.rank > 0 && { label: "Server rank", value: `#${stats.rank.toLocaleString()}`, Icon: OwnerCrownIcon }
            ].filter(metric => metric !== false)
        }
    ];
    const showHourly = messagesVisible && voiceVisible && stats.hourly?.length === 24 && stats.hourly.some(value => value > 0);

    return (
        <section className="vc-stalkly-section vc-stalkly-overview" aria-label="Stalkly statistics">
            <div className="vc-stalkly-overview-metrics">
                {metricGroups.map(({ id, metrics }) => !!metrics.length && (
                    <div key={id} className={`vc-stalkly-stats-grid vc-stalkly-stats-grid--${id}`}>
                        {metrics.map(metric => (
                            <div className="vc-stalkly-stat" key={metric.label}>
                                <span className="vc-stalkly-stat-label"><metric.Icon aria-hidden="true" />{metric.label}</span>
                                <span className="vc-stalkly-stat-value">{metric.value}</span>
                            </div>
                        ))}
                    </div>
                ))}
                {!messagesVisible && !voiceVisible && <span className="vc-stalkly-muted">Message and voice stats are hidden.</span>}
                {messagesVisible && stats.xp_next > 0 && (
                    <div className="vc-stalkly-progress">
                        <div>
                            <span>Level progress</span>
                            <span>{stats.xp.toLocaleString()} / {stats.xp_next.toLocaleString()} XP</span>
                        </div>
                        <progress aria-label="Level progress" value={stats.xp} max={stats.xp_next} />
                    </div>
                )}
            </div>
            {showHourly && <ActivityChart title="Global activity · UTC" series={stats.hourly} countLabel="events" />}
        </section>
    );
}

function ProfileContent({ userId, guildId, apiKey }: {
    userId: string; guildId: string | null; apiKey: string;
}) {
    const [profileHidden, setProfileHidden] = useState(false);
    const [profile, error, pending] = useAwaiter(() => getStalklyProfile(apiKey, userId, guildId));

    if (pending) return <div className="vc-stalkly-card vc-stalkly-muted" role="status">Loading Stalkly profile…</div>;
    if (!profile || profileHidden) {
        return (
            <section className="vc-stalkly-card" aria-label="Stalkly">
                <span className="vc-stalkly-muted" role="status">{profileHidden ? "This member has hidden their Stalkly profile." : errorMessage(error)}</span>
            </section>
        );
    }

    return (
        <>
            <ProfileHeader profile={profile} />
            <StalklyDetailSections profile={profile} apiKey={apiKey}
                overview={<ProfileOverview profile={profile} />} hideProfile={setProfileHidden} />
        </>
    );
}

function StalklyPanel({ user }: { user?: ProfileUser; }) {
    const { apiKey, scopeToGuild } = settings.use(["apiKey", "scopeToGuild"]);
    const selectedGuildId = useStateFromStores([SelectedGuildStore], () => SelectedGuildStore.getGuildId());
    const guildId = scopeToGuild ? selectedGuildId : null;
    const key = apiKey.trim();

    if (!user || user.bot) return null;
    return (
        <div className="vc-stalkly-tab">
            {key ? <ProfileContent key={JSON.stringify([user.id, guildId, key])} userId={user.id} guildId={guildId} apiKey={key} /> : (
                <section className="vc-stalkly-card" aria-label="Stalkly setup">
                    <span className="vc-stalkly-muted">Connect your Stalkly account to see profile stats.</span>
                    <Button type="button" variant="none" size="small" className="vc-stalkly-action vc-stalkly-action--primary"
                        onClick={() => openPluginModal(Vencord.Plugins.plugins.StalklyProfile)}>
                        Add API key
                    </Button>
                </section>
            )}
        </div>
    );
}

function StalklyLauncher({ user, variant = "popout" }: { user?: ProfileUser; variant?: LauncherVariant; }) {
    if (!user || user.bot) return null;

    return (
        <div className={`vc-stalkly-launcher vc-stalkly-launcher--${variant}`}>
            <Button type="button" variant="none" className="vc-stalkly-launch-button"
                aria-haspopup="dialog" onClick={() => openStalklyModal(user)}>
                <span><EyeIcon aria-hidden="true" />Stalkly</span>
                <RightArrow aria-hidden="true" />
            </Button>
        </div>
    );
}

const SafeStalklyPanel = ErrorBoundary.wrap(StalklyPanel, { noop: true });
const stalklyMenu: NavContextMenuPatchCallback = (children, { user }: { user?: User; }) => {
    if (!user || user.bot) return;

    children.push(
        <Menu.MenuItem id="vc-stalkly-profile" label="View Stalkly profile" action={() => openStalklyModal(user)} />
    );
};

export default definePlugin({
    name: "StalklyProfile",
    description: "Explore Stalkly profile stats, activity, voice and messages inside Discord.",
    authors: [{ name: "emirhan", id: 0n }],

    settings,
    settingsAboutComponent: ConnectionSettings,
    contextMenus: {
        "user-context": stalklyMenu,
        "user-profile-actions": stalklyMenu,
        "user-profile-overflow-menu": stalklyMenu
    },
    start() {
        if (settings.store.apiKey.trim()) void ensureStalklyCspAllowed();
    },
    stop: clearStalklySession,

    patches: [
        {
            find: '"UserProfilePopout");',
            replacement: {
                match: /user:(\i),widgets:.{0,100}?\}\),/,
                replace: "$&$self.renderStalklyCard({user:$1}),"
            }
        },
        {
            find: ".SIDEBAR,disableToolbar:",
            replacement: {
                match: /user:(\i),widgets:.{0,100}?\}\),(?=.{0,100}user:\i,currentUser:\i)/,
                replace: '$&$self.renderStalklyCard({user:$1,variant:"sidebar"}),'
            }
        },
        {
            find: ".BOT_DATA_ACCESS?(",
            group: true,
            replacement: [
                {
                    match: /items:(\i),initialSection:(\i),onClose:(\i)\}=(\i),/,
                    replace: "items:vcStalklyItems,initialSection:$2,onClose:$3}=$4,$1=$self.addStalklySection(vcStalklyItems,$4.user),"
                },
                {
                    match: /((\i)===\i\.\i\.BOT_DATA_ACCESS\?\(0,\i\.jsx\)\(\i,\{user:(\i)\}\)):null/,
                    replace: '$1:$2==="STALKLY"?$self.renderStalklyTab({user:$3}):null'
                }
            ]
        }
    ],

    addStalklySection(sections: { text: string; section: string; }[], user?: User) {
        if (!user || user.bot) return sections;
        return [...sections, { text: "Stalkly", section: "STALKLY" }];
    },

    renderStalklyCard: ErrorBoundary.wrap(StalklyLauncher, { noop: true }),
    renderStalklyTab: SafeStalklyPanel
});
